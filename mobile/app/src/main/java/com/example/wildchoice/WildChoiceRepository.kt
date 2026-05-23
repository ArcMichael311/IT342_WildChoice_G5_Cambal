package com.example.wildchoice

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.time.Instant
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val TAG = "WildChoiceRepo"

data class WildChoiceUser(
    val userId: String,
    val email: String,
    val username: String,
    val role: String,
    val accountCreated: String,
    val accessToken: String,
    val refreshToken: String = ""
)

data class WildChoiceProfile(
    val id: String,
    val email: String,
    val username: String,
    val role: String,
    val createdAt: String
)

data class WildChoicePoll(
    val id: String,
    val title: String,
    val description: String,
    val options: List<String>,
    val startAt: String,
    val endAt: String,
    val createdBy: String,
    val createdByName: String,
    val createdAt: String
)

data class WildChoiceVote(
    val pollId: String,
    val voterId: String,
    val option: String,
    val createdAt: String
)

data class WildChoiceSnapshot(
    val polls: List<WildChoicePoll>,
    val votes: List<WildChoiceVote>
)

data class WildChoiceSummary(
    val poll: WildChoicePoll,
    val totalVotes: Int,
    val counts: List<Pair<String, Int>>,
    val winner: String?
)

enum class WildChoiceScreen {
    DASHBOARD,
    VOTING_POLL,
    VOTE_CAST,
    RESULT,
    PROFILE,
    USER_VERIFICATION
}

object WildChoiceSessionStore {
    private const val PREFS = "wildchoice_session"
    private const val KEY_TOKEN = "token"
    private const val KEY_USER = "user_json"

    fun save(context: Context, user: WildChoiceUser) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_TOKEN, user.accessToken)
            .putString(
                KEY_USER,
                JSONObject()
                    .put("userId", user.userId)
                    .put("email", user.email)
                    .put("username", user.username)
                    .put("role", user.role)
                    .put("accountCreated", user.accountCreated)
                    .put("accessToken", user.accessToken)
                    .put("refreshToken", user.refreshToken)
                    .toString()
            )
            .apply()
    }

    fun load(context: Context): WildChoiceUser? {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val token = prefs.getString(KEY_TOKEN, null) ?: return null
        val rawUser = prefs.getString(KEY_USER, null) ?: return null

        return try {
            wildChoiceUserFromJson(JSONObject(rawUser), token)
        } catch (_: Exception) {
            null
        }
    }

    fun clear(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .clear()
            .apply()
    }
}

class WildChoiceRepository {
    private val baseUrl = BuildConfig.SUPABASE_URL.trim().trimEnd('/')
    private val anonKey = BuildConfig.SUPABASE_ANON_KEY.trim()

    fun hasConfiguration(): Boolean {
        return baseUrl.isNotBlank() && anonKey.isNotBlank()
    }

    suspend fun restoreSession(context: Context): WildChoiceUser? {
        Log.d(TAG, "restoreSession() START")
        val stored = WildChoiceSessionStore.load(context)
        if (stored == null) {
            Log.d(TAG, "restoreSession() - no stored session")
            return null
        }
        Log.d(TAG, "restoreSession() - found stored user: ${stored.email}")
        
        return runCatching {
            fetchCurrentUser(stored.accessToken)?.also { 
                Log.d(TAG, "restoreSession() - token still valid") 
            } ?: run {
                Log.d(TAG, "restoreSession() - token expired, attempting refresh")
                refreshSession(stored.refreshToken)?.also { 
                    Log.d(TAG, "restoreSession() - refresh succeeded") 
                } ?: run {
                    Log.d(TAG, "restoreSession() - refresh failed, falling back to stored session")
                    stored
                }
            }
        }.getOrElse { e ->
            Log.e(TAG, "restoreSession() error: ${e.message}, using stored session", e)
            stored
        }
    }

    private suspend fun refreshSession(refreshToken: String): WildChoiceUser? {
        if (refreshToken.isBlank()) {
            Log.d(TAG, "refreshSession() - no refresh token available")
            return null
        }

        Log.d(TAG, "refreshSession() START")
        return try {
            val response = requestObject(
                path = "/auth/v1/token?grant_type=refresh_token",
                method = "POST",
                body = formBody(
                    mapOf(
                        "refresh_token" to refreshToken
                    )
                ),
                contentType = "application/x-www-form-urlencoded",
                debugContext = "refreshSession"
            )

            val accessToken = response.optString("access_token")
            if (accessToken.isBlank()) {
                Log.w(TAG, "refreshSession() - no access token in response")
                return null
            }

            val newRefreshToken = response.optString("refresh_token", refreshToken)
            val authUser = response.optJSONObject("user")
            if (authUser == null) {
                Log.w(TAG, "refreshSession() - no user object in response")
                return null
            }
            
            Log.d(TAG, "refreshSession() SUCCESS")
            buildUser(accessToken, newRefreshToken, authUser, authUser.optString("email"), null)
        } catch (e: Exception) {
            Log.e(TAG, "refreshSession() FAILED: ${e.message}", e)
            null
        }
    }

    suspend fun login(email: String, password: String): WildChoiceUser {
        Log.d(TAG, "login() START: email=$email")
        try {
            val response = requestObject(
                path = "/auth/v1/token?grant_type=password",
                method = "POST",
                body = formBody(
                    mapOf(
                        "email" to email,
                        "password" to password
                    )
                ),
                contentType = "application/x-www-form-urlencoded",
                debugContext = "login"
            )

            Log.d(TAG, "login() response keys: ${response.keys().asSequence().toList()}")
            val accessToken = response.getString("access_token")
            val refreshToken = response.optString("refresh_token", "")
            val authUser = response.getJSONObject("user")
            Log.d(TAG, "login() SUCCESS: userId=${authUser.optString("id")}, email=$email")
            return buildUser(accessToken, refreshToken, authUser, email, null)
        } catch (e: Exception) {
            Log.e(TAG, "login() FAILED: ${e.message}", e)
            throw e
        }
    }

    suspend fun register(username: String, email: String, password: String): WildChoiceUser {
        Log.d(TAG, "register() START: username=$username, email=$email")
        try {
            val response = requestObject(
                path = "/auth/v1/signup",
                method = "POST",
                body = JSONObject()
                    .put("email", email)
                    .put("password", password)
                    .put(
                        "data",
                        JSONObject()
                            .put("username", username)
                            .put("role", defaultRoleForEmail(email))
                    )
                    .toString(),
                debugContext = "register"
            )

            Log.d(TAG, "register() response keys: ${response.keys().asSequence().toList()}")
            
            // Signup response structure when email confirmation is required:
            // { "user": {...}, "session": null }  <- NO SESSION until email is confirmed
            // OR
            // { "user": {...}, "session": {...} } <- Session exists (email confirmation not required)
            
            val authUser = response.optJSONObject("user") ?: throw IllegalStateException(
                "Registration failed: No user data returned. Please check your credentials."
            )
            
            val userId = authUser.optString("id")
            Log.d(TAG, "register() - user registered with id=$userId")
            
            // Check if a session was returned (email confirmation may not be required)
            val session = response.optJSONObject("session")
            if (session == null) {
                Log.d(TAG, "register() - email confirmation required, no immediate session")
                throw IllegalStateException("Check your email to confirm your account before logging in.")
            }
            
            // Session exists - proceed normally
            val accessToken = session.optString("access_token", "")
            val refreshToken = session.optString("refresh_token", "")
            
            if (accessToken.isBlank()) {
                Log.w(TAG, "register() - session has no access token")
                throw IllegalStateException("Registration incomplete. Please check your email.")
            }

            Log.d(TAG, "register() SUCCESS: userId=$userId, email=$email")
            
            // Upsert profile immediately
            try {
                val upsertPayload = JSONArray().put(
                    JSONObject()
                        .put("id", userId)
                        .put("email", email)
                        .put("username", username)
                        .put("role", defaultRoleForEmail(email))
                        .put("created_at", authUser.optString("created_at", currentIso()))
                )
                requestArray(
                    path = "/rest/v1/profiles?on_conflict=id",
                    method = "POST",
                    token = accessToken,
                    body = upsertPayload.toString(),
                    contentType = "application/json"
                )
                Log.d(TAG, "register() - profile upserted successfully")
            } catch (e: Exception) {
                Log.w(TAG, "register() - profile upsert failed (non-fatal): ${e.message}")
            }
            
            return buildUser(accessToken, refreshToken, authUser, email, username)
        } catch (e: Exception) {
            Log.e(TAG, "register() FAILED: ${e.message}", e)
            throw e
        }
    }

    suspend fun listProfiles(token: String): List<WildChoiceProfile> {
        val rows = requestArray(
            path = "/rest/v1/profiles?select=id,email,username,role,created_at&order=created_at.asc",
            token = token
        )

        return rows.map { it.toProfile() }
    }

    suspend fun updateRole(token: String, profileId: String, role: String) {
        requestArray(
            path = "/rest/v1/profiles?id=eq.${encode(profileId)}",
            method = "PATCH",
            token = token,
            body = JSONObject().put("role", role).toString()
        )
    }

    suspend fun listPolls(token: String): List<WildChoicePoll> {
        val rows = requestArray(
            path = "/rest/v1/polls?select=*&order=start_at.asc",
            token = token
        )

        return rows.map { it.toPoll() }
    }

    suspend fun listVotes(token: String): List<WildChoiceVote> {
        val rows = requestArray(
            path = "/rest/v1/poll_votes?select=id,poll_id,voter_id,option,created_at&order=created_at.desc",
            token = token
        )

        return rows.map {
            WildChoiceVote(
                pollId = it.optString("poll_id"),
                voterId = it.optString("voter_id"),
                option = it.optString("option"),
                createdAt = it.optString("created_at")
            )
        }
    }

    suspend fun submitVote(token: String, userId: String, pollId: String, option: String) {
        requestArray(
            path = "/rest/v1/poll_votes?on_conflict=poll_id,voter_id",
            method = "POST",
            token = token,
            body = JSONArray()
                .put(
                    JSONObject()
                        .put("poll_id", pollId)
                        .put("voter_id", userId)
                        .put("option", option)
                        .put("created_at", currentIso())
                )
                .toString()
        )
    }

    suspend fun createPoll(
        token: String,
        user: WildChoiceUser,
        title: String,
        description: String,
        options: List<String>,
        startAt: String,
        endAt: String
    ): WildChoicePoll {
        val payload = JSONObject()
            .put("client_id", UUID.randomUUID().toString())
            .put("title", title)
            .put("description", description)
            .put("options", JSONArray(options))
            .put("start_at", startAt)
            .put("end_at", endAt)
            .put("created_by", user.userId)
            .put("created_by_name", user.username)
            .put("created_at", currentIso())

        val rows = requestArray(
            path = "/rest/v1/polls?on_conflict=client_id",
            method = "POST",
            token = token,
            body = JSONArray().put(payload).toString()
        )

        return (rows.firstOrNull() ?: payload).toPoll()
    }

    suspend fun loadSnapshot(token: String): WildChoiceSnapshot {
        val polls = listPolls(token)
        val votes = listVotes(token)
        return WildChoiceSnapshot(polls = polls, votes = votes)
    }

    suspend fun fetchCurrentUser(token: String): WildChoiceUser? {
        Log.d(TAG, "fetchCurrentUser() START")
        return try {
            val response = requestObject(
                path = "/auth/v1/user",
                method = "GET",
                token = token,
                debugContext = "fetchCurrentUser"
            )

            val userId = response.optString("id")
            if (userId.isBlank()) {
                Log.w(TAG, "fetchCurrentUser() - no user ID in response")
                return null
            }

            val refreshToken = response.optString("refresh_token", "")
            Log.d(TAG, "fetchCurrentUser() SUCCESS: userId=$userId")
            buildUser(token, refreshToken, response, response.optString("email"), null)
        } catch (e: Exception) {
            Log.w(TAG, "fetchCurrentUser() FAILED (session invalid): ${e.message}")
            null
        }
    }

    private suspend fun buildUser(
        accessToken: String,
        refreshToken: String,
        authUser: JSONObject,
        emailHint: String?,
        fallbackUsername: String?
    ): WildChoiceUser {
        Log.d(TAG, "buildUser() START: emailHint=$emailHint, fallbackUsername=$fallbackUsername")
        try {
            val userId = authUser.optString("id")
            val email = authUser.optString("email", emailHint.orEmpty())
            val metadata = authUser.optJSONObject("user_metadata") ?: JSONObject()
            val metadataUsername = metadata.optString("username")
            Log.d(TAG, "buildUser() - userId=$userId, email=$email, metadataUsername=$metadataUsername")

            val resolvedUsername = when {
                metadataUsername.isNotBlank() -> metadataUsername
                !fallbackUsername.isNullOrBlank() -> fallbackUsername
                email.isNotBlank() -> email.substringBefore('@')
                else -> "WildChoice User"
            }

            val profile = runCatching { 
                Log.d(TAG, "buildUser() - fetching profile for userId=$userId")
                fetchProfile(accessToken, userId, email) 
            }.getOrNull()
            Log.d(TAG, "buildUser() - profile fetch result: ${if (profile != null) "found" else "not found"}")

            val resolvedRole = when {
                email.equals(DEFAULT_ADMIN_EMAIL, ignoreCase = true) -> "admin"
                profile?.role?.isNotBlank() == true -> profile.role
                metadata.optString("role").isNotBlank() -> metadata.optString("role")
                else -> defaultRoleForEmail(email)
            }

            val resolvedUser = WildChoiceUser(
                userId = userId,
                email = email,
                username = profile?.username?.ifBlank { resolvedUsername } ?: resolvedUsername,
                role = resolvedRole,
                accountCreated = authUser.optString("created_at", currentIso()),
                accessToken = accessToken,
                refreshToken = refreshToken
            )

            Log.d(TAG, "buildUser() - upserting profile")
            runCatching { 
                upsertProfile(accessToken, resolvedUser)
                Log.d(TAG, "buildUser() - profile upsert succeeded")
            }.onFailure {
                Log.w(TAG, "buildUser() - profile upsert failed (non-fatal): ${it.message}")
            }
            
            Log.d(TAG, "buildUser() SUCCESS: userId=$userId, username=${resolvedUser.username}, role=$resolvedRole")
            return resolvedUser
        } catch (e: Exception) {
            Log.e(TAG, "buildUser() FAILED: ${e.message}", e)
            throw e
        }
    }

    private suspend fun fetchProfile(token: String, userId: String, email: String): WildChoiceProfile? {
        val byId = requestArray(
            path = "/rest/v1/profiles?select=id,email,username,role,created_at&id=eq.${encode(userId)}",
            token = token
        ).firstOrNull()

        if (byId != null) {
            return byId.toProfile()
        }

        if (email.isNotBlank()) {
            val byEmail = requestArray(
                path = "/rest/v1/profiles?select=id,email,username,role,created_at&email=eq.${encode(email)}",
                token = token
            ).firstOrNull()

            if (byEmail != null) {
                return byEmail.toProfile()
            }
        }

        return null
    }

    private suspend fun upsertProfile(token: String, user: WildChoiceUser) {
        requestArray(
            path = "/rest/v1/profiles?on_conflict=id",
            method = "POST",
            token = token,
            body = JSONArray()
                .put(
                    JSONObject()
                        .put("id", user.userId)
                        .put("email", user.email)
                        .put("username", user.username)
                        .put("role", user.role)
                        .put("created_at", user.accountCreated.ifBlank { currentIso() })
                )
                .toString()
        )
    }

    private suspend fun requestObject(
        path: String,
        method: String,
        token: String? = null,
        body: String? = null,
        contentType: String = "application/json",
        debugContext: String = ""
    ): JSONObject {
        val response = request(path, method, token, body, contentType, debugContext)
        return JSONObject(response)
    }

    private suspend fun requestArray(
        path: String,
        method: String = "GET",
        token: String? = null,
        body: String? = null,
        contentType: String = "application/json"
    ): List<JSONObject> {
        val response = request(path, method, token, body, contentType).trim()
        if (response.isBlank()) {
            return emptyList()
        }

        return when {
            response.startsWith("[") -> {
                val array = JSONArray(response)
                List(array.length()) { index -> array.getJSONObject(index) }
            }
            response.startsWith("{") -> listOf(JSONObject(response))
            else -> emptyList()
        }
    }

    private suspend fun request(
        path: String,
        method: String,
        token: String?,
        body: String?,
        contentType: String,
        debugContext: String = ""
    ): String {
        return withContext(Dispatchers.IO) {
            val fullUrl = baseUrl + path
            Log.d(TAG, "request() $debugContext START: $method $path")
            if (body != null) {
                Log.d(TAG, "request() body: ${body.take(200)}")
            }

            val connection = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 15_000
                readTimeout = 15_000
                setRequestProperty("apikey", anonKey)
                setRequestProperty("Authorization", "Bearer ${token ?: anonKey}")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Content-Type", contentType)
                if (body != null) {
                    doOutput = true
                    setRequestProperty("Prefer", "return=representation, resolution=merge-duplicates")
                }
            }

            if (body != null) {
                connection.outputStream.use { output ->
                    output.write(body.toByteArray(StandardCharsets.UTF_8))
                }
            }

            val responseCode = connection.responseCode
            Log.d(TAG, "request() HTTP $responseCode")
            
            val stream = if (responseCode in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() }.orEmpty()

            Log.d(TAG, "request() response: ${response.take(400)}")

            if (responseCode !in 200..299) {
                val errorMsg = parseError(response, responseCode)
                Log.e(TAG, "request() $debugContext ERROR: $errorMsg (HTTP $responseCode)")
                throw IllegalStateException(errorMsg)
            }

            Log.d(TAG, "request() $debugContext SUCCESS")
            response
        }
    }

    private fun parseError(response: String, code: Int): String {
        if (response.isBlank()) {
            return "Supabase request failed with HTTP $code."
        }

        return runCatching {
            val json = JSONObject(response)
            json.optString("msg")
                .ifBlank { json.optString("message") }
                .ifBlank { json.optString("error_description") }
                .ifBlank { response }
        }.getOrDefault(response)
    }

    private fun formBody(values: Map<String, String>): String {
        return values.entries.joinToString("&") { (key, value) ->
            "${encode(key)}=${encode(value)}"
        }
    }

    private fun encode(value: String): String = URLEncoder.encode(value, StandardCharsets.UTF_8.name())

    private fun currentIso(): String = Instant.now().toString()

    private fun defaultRoleForEmail(email: String): String {
        return if (email.equals(DEFAULT_ADMIN_EMAIL, ignoreCase = true)) "admin" else "student"
    }

    private fun JSONObject.toProfile(): WildChoiceProfile {
        return WildChoiceProfile(
            id = optString("id"),
            email = optString("email"),
            username = optString("username", optString("email").substringBefore('@')),
            role = optString("role", defaultRoleForEmail(optString("email"))),
            createdAt = optString("created_at", currentIso())
        )
    }

    private fun JSONObject.toPoll(): WildChoicePoll {
        val rawOptions = opt("options")
        val options = when (rawOptions) {
            is JSONArray -> List(rawOptions.length()) { index -> rawOptions.optString(index) }.filter { it.isNotBlank() }
            is String -> rawOptions.split(',').map { it.trim() }.filter { it.isNotBlank() }
            else -> emptyList()
        }

        return WildChoicePoll(
            id = optString("client_id", optString("id", UUID.randomUUID().toString())),
            title = optString("title", "Untitled Poll"),
            description = optString("description"),
            options = options,
            startAt = optString("start_at", optString("startAt")),
            endAt = optString("end_at", optString("endAt")),
            createdBy = optString("created_by", optString("createdBy")),
            createdByName = optString("created_by_name", optString("createdByName", "Unknown")),
            createdAt = optString("created_at", optString("createdAt", currentIso()))
        )
    }

    companion object {
        const val DEFAULT_ADMIN_EMAIL = "cit.admin@cit.edu"
    }
}

private fun wildChoiceUserFromJson(json: JSONObject, token: String): WildChoiceUser {
    return WildChoiceUser(
        userId = json.optString("userId"),
        email = json.optString("email"),
        username = json.optString("username"),
        role = json.optString("role", "student"),
        accountCreated = json.optString("accountCreated"),
        accessToken = token,
        refreshToken = json.optString("refreshToken")
    )
}
