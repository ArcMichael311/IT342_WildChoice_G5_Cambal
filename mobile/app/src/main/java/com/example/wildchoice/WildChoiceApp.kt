package com.example.wildchoice

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Divider
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.example.wildchoice.ui.theme.AccentOrange
import com.example.wildchoice.ui.theme.AccentRed
import com.example.wildchoice.ui.theme.BorderGray
import com.example.wildchoice.ui.theme.DarkGray
import com.example.wildchoice.ui.theme.DarkerMaroon
import com.example.wildchoice.ui.theme.ErrorRed
import com.example.wildchoice.ui.theme.LightGray
import com.example.wildchoice.ui.theme.PrimaryMaroon
import com.example.wildchoice.ui.theme.White
import kotlinx.coroutines.launch

private data class DrawerItem(
    val screen: WildChoiceScreen,
    val label: String,
    @DrawableRes val iconRes: Int
)

@Composable
fun WildChoiceApp() {
    val context = LocalContext.current
    val repository = remember { WildChoiceRepository() }
    var bootstrapping by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf("") }
    var session by remember { mutableStateOf<WildChoiceUser?>(null) }

    LaunchedEffect(Unit) {
        if (!repository.hasConfiguration()) {
            errorMessage = "Supabase config is missing from mobile/local.properties."
            bootstrapping = false
            return@LaunchedEffect
        }

        session = repository.restoreSession(context)
        bootstrapping = false
    }

    Surface(modifier = Modifier.fillMaxSize()) {
        when {
            bootstrapping -> LoadingScreen()
            errorMessage.isNotBlank() -> ConfigErrorScreen(errorMessage)
            session == null -> AuthScreen(
                repository = repository,
                onAuthenticated = { user ->
                    WildChoiceSessionStore.save(context, user)
                    session = user
                }
            )
            else -> MainShell(
                repository = repository,
                session = session!!,
                onLogout = {
                    WildChoiceSessionStore.clear(context)
                    session = null
                }
            )
        }
    }
}

@Composable
private fun LoadingScreen() {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
    }
}

@Composable
private fun ConfigErrorScreen(message: String) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(LightGray),
        contentAlignment = Alignment.Center
    ) {
        Card(
            modifier = Modifier
                .padding(24.dp)
                .fillMaxWidth(0.9f),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = White),
            elevation = CardDefaults.cardElevation(defaultElevation = 8.dp)
        ) {
            Column(modifier = Modifier.padding(24.dp)) {
                Text(
                    text = "WildChoice",
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.Black,
                    color = PrimaryMaroon
                )
                Spacer(modifier = Modifier.height(12.dp))
                Text(
                    text = "Configuration Error",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = ErrorRed
                )
                Spacer(modifier = Modifier.height(12.dp))
                Text(
                    text = message,
                    color = DarkGray,
                    fontSize = MaterialTheme.typography.bodySmall.fontSize
                )
                Spacer(modifier = Modifier.height(12.dp))
                Text(
                    text = "Supabase Configuration:\n" +
                            "• Check that mobile/local.properties contains:\n" +
                            "  - supabase.url\n" +
                            "  - supabase.anon.key\n" +
                            "• Rebuild the app after adding credentials",
                    color = DarkGray,
                    fontSize = MaterialTheme.typography.bodySmall.fontSize
                )
            }
        }
    }
}

@Composable
private fun AuthScreen(
    repository: WildChoiceRepository,
    onAuthenticated: (WildChoiceUser) -> Unit
) {
    val scope = rememberCoroutineScope()
    var isLogin by remember { mutableStateOf(true) }
    var username by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var authError by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                brush = Brush.verticalGradient(
                    colors = listOf(PrimaryMaroon, DarkerMaroon),
                    startY = 0f,
                    endY = Float.POSITIVE_INFINITY
                )
            ),
        contentAlignment = Alignment.Center
    ) {
        Card(
            modifier = Modifier
                .fillMaxWidth(0.85f)
                .padding(24.dp),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = White)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(32.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = "WildChoice",
                    style = MaterialTheme.typography.displaySmall,
                    fontWeight = FontWeight.Black,
                    color = PrimaryMaroon
                )
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = if (isLogin) "Sign in to continue" else "Create your WildChoice account",
                    color = DarkGray
                )
                Spacer(modifier = Modifier.height(24.dp))

                Row(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    OutlinedButton(
                        onClick = { 
                            isLogin = true
                            authError = ""
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Login")
                    }
                    OutlinedButton(
                        onClick = { 
                            isLogin = false
                            authError = ""
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Register")
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                if (authError.isNotBlank()) {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = Color(0xFFfee))
                    ) {
                        Text(
                            text = authError,
                            color = ErrorRed,
                            modifier = Modifier.padding(12.dp),
                            fontSize = MaterialTheme.typography.bodySmall.fontSize
                        )
                    }
                    Spacer(modifier = Modifier.height(12.dp))
                }

                if (!isLogin) {
                    OutlinedTextField(
                        value = username,
                        onValueChange = { username = it },
                        label = { Text("Username") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        enabled = !loading
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                }

                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    enabled = !loading
                )

                Spacer(modifier = Modifier.height(12.dp))

                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Password") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    enabled = !loading
                )

                if (!isLogin) {
                    Spacer(modifier = Modifier.height(12.dp))
                    OutlinedTextField(
                        value = confirmPassword,
                        onValueChange = { confirmPassword = it },
                        label = { Text("Confirm Password") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        enabled = !loading
                    )
                }

                Spacer(modifier = Modifier.height(20.dp))

                Button(
                    onClick = {
                        if (loading) {
                            return@Button
                        }

                        authError = ""
                        loading = true
                        scope.launch {
                            try {
                                val trimmedEmail = email.trim()
                                if (trimmedEmail.isEmpty() || password.isEmpty()) {
                                    authError = "Please enter all required fields."
                                    loading = false
                                    return@launch
                                }

                                val user = if (isLogin) {
                                    repository.login(trimmedEmail, password)
                                } else {
                                    if (username.trim().isEmpty()) {
                                        authError = "Username cannot be empty."
                                        loading = false
                                        return@launch
                                    }
                                    if (password != confirmPassword) {
                                        authError = "Passwords do not match."
                                        loading = false
                                        return@launch
                                    }
                                    repository.register(username.trim(), trimmedEmail, password)
                                }

                                onAuthenticated(user)
                            } catch (failure: Exception) {
                                authError = failure.message ?: "Authentication failed. Please try again."
                            } finally {
                                loading = false
                            }
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    enabled = !loading,
                    colors = androidx.compose.material3.ButtonDefaults.buttonColors(
                        containerColor = PrimaryMaroon,
                        contentColor = White
                    )
                ) {
                    Text(
                        if (loading) "Please wait..." else if (isLogin) "Login" else "Register",
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MainShell(
    repository: WildChoiceRepository,
    session: WildChoiceUser,
    onLogout: () -> Unit
) {
    val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    var currentScreen by remember { mutableStateOf(WildChoiceScreen.DASHBOARD) }
    val menuItems = remember(session.role) { menuItemsForRole(session.role) }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet(
                modifier = Modifier.width(288.dp),
                drawerContainerColor = White
            ) {
                Column(modifier = Modifier.padding(20.dp)) {
                    Text(
                        text = "WildChoice",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = PrimaryMaroon
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(text = session.username, color = DarkGray)
                    Text(
                        text = session.role.replaceFirstChar { it.uppercaseChar() },
                        color = AccentOrange,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(modifier = Modifier.height(20.dp))

                    menuItems.forEach { item ->
                        NavigationDrawerItem(
                            label = { Text(item.label) },
                            icon = { DrawerIcon(item.iconRes, item.label) },
                            selected = currentScreen == item.screen,
                            onClick = {
                                currentScreen = item.screen
                                scope.launch { drawerState.close() }
                            }
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                    }

                    Divider(modifier = Modifier.padding(vertical = 16.dp))

                    NavigationDrawerItem(
                        label = { Text("Logout") },
                        icon = { DrawerIcon(R.drawable.logout, "Logout") },
                        selected = false,
                        onClick = onLogout
                    )
                }
            }
        }
    ) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = {
                        Text(
                            screenTitle(currentScreen),
                            color = PrimaryMaroon,
                            fontWeight = FontWeight.Bold
                        )
                    },
                    navigationIcon = {
                        androidx.compose.material3.IconButton(
                            onClick = { scope.launch { drawerState.open() } }
                        ) {
                            Text(
                                text = "☰",
                                style = MaterialTheme.typography.titleLarge,
                                color = PrimaryMaroon
                            )
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = White,
                        titleContentColor = PrimaryMaroon,
                        navigationIconContentColor = PrimaryMaroon
                    )
                )
            },
            containerColor = LightGray
        ) { paddingValues ->
            Box(modifier = Modifier.padding(paddingValues)) {
                when (currentScreen) {
                    WildChoiceScreen.DASHBOARD -> DashboardScreen(repository, session)
                    WildChoiceScreen.VOTING_POLL -> VotingPollScreen(repository, session)
                    WildChoiceScreen.VOTE_CAST -> VoteCastScreen(repository, session)
                    WildChoiceScreen.RESULT -> ResultScreen(repository, session)
                    WildChoiceScreen.PROFILE -> ProfileScreen(session, onLogout)
                    WildChoiceScreen.USER_VERIFICATION -> UserVerificationScreen(repository, session)
                }
            }
        }
    }
}

@Composable
private fun DashboardScreen(repository: WildChoiceRepository, session: WildChoiceUser) {
    var loading by remember { mutableStateOf(true) }
    var snapshot by remember { mutableStateOf<WildChoiceSnapshot?>(null) }
    var message by remember { mutableStateOf("") }

    val scope = rememberCoroutineScope()

    suspend fun refresh() {
        loading = true
        message = ""
        try {
            snapshot = repository.loadSnapshot(session.accessToken)
        } catch (failure: Exception) {
            message = failure.message ?: "Unable to load dashboard."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(session.accessToken) {
        refresh()
    }

    ScreenBody(title = "Dashboard", subtitle = "Welcome, ${session.username}") {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
            StatCard(label = "Role", value = session.role.replaceFirstChar { it.uppercaseChar() }, modifier = Modifier.weight(1f))
            StatCard(label = "User", value = session.username, modifier = Modifier.weight(1f))
        }

        Spacer(modifier = Modifier.height(12.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
            val polls = snapshot?.polls.orEmpty()
            StatCard(label = "Polls", value = polls.size.toString(), modifier = Modifier.weight(1f))
            StatCard(label = "Votes", value = snapshot?.votes?.size?.toString() ?: "0", modifier = Modifier.weight(1f))
        }

        Spacer(modifier = Modifier.height(16.dp))

        OutlinedButton(onClick = { scope.launch { refresh() } }) {
            Text("Refresh")
        }

        Spacer(modifier = Modifier.height(16.dp))

        when {
            loading -> LoadingInline()
            message.isNotBlank() -> Text(message, color = MaterialTheme.colorScheme.error)
            snapshot == null -> Text("No dashboard data available.")
            else -> {
                val activePolls = snapshot!!.polls.filter { statusForPoll(it) == "active" }
                val upcomingPolls = snapshot!!.polls.filter { statusForPoll(it) == "upcoming" }

                SectionCard(title = "Upcoming Voting Schedule") {
                    if (upcomingPolls.isEmpty()) {
                        Text("No upcoming schedules yet.")
                    } else {
                        upcomingPolls.take(3).forEach { poll ->
                            PollPreviewCard(poll)
                            Spacer(modifier = Modifier.height(12.dp))
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                SectionCard(title = "Live Election Percentages") {
                    if (activePolls.isEmpty()) {
                        Text("No active elections at the moment.")
                    } else {
                        activePolls.take(3).forEach { poll ->
                            PollSummaryCard(summaryForPoll(poll, snapshot!!.votes))
                            Spacer(modifier = Modifier.height(12.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun VotingPollScreen(repository: WildChoiceRepository, session: WildChoiceUser) {
    var loading by remember { mutableStateOf(true) }
    var snapshot by remember { mutableStateOf<WildChoiceSnapshot?>(null) }
    var message by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    suspend fun refresh() {
        loading = true
        message = ""
        try {
            snapshot = repository.loadSnapshot(session.accessToken)
        } catch (failure: Exception) {
            message = failure.message ?: "Unable to load polls."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(session.accessToken) {
        refresh()
    }

    ScreenBody(title = "Voting Poll", subtitle = "Cast your vote on active polls") {
        when {
            loading -> LoadingInline()
            message.isNotBlank() -> Text(message, color = MaterialTheme.colorScheme.error)
            snapshot == null -> Text("No polls available.")
            else -> {
                val activePolls = snapshot!!.polls.filter { statusForPoll(it) == "active" }
                if (activePolls.isEmpty()) {
                    Text("No active polls right now.")
                } else {
                    activePolls.forEach { poll ->
                        SectionCard(title = poll.title) {
                            Text(poll.description.ifBlank { "No description provided." })
                            Spacer(modifier = Modifier.height(12.dp))
                            poll.options.forEach { option ->
                                Button(
                                    onClick = {
                                        scope.launch {
                                            try {
                                                repository.submitVote(session.accessToken, session.userId, poll.id, option)
                                                refresh()
                                            } catch (failure: Exception) {
                                                message = failure.message ?: "Unable to submit vote."
                                            }
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(option)
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                            }
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun VoteCastScreen(repository: WildChoiceRepository, session: WildChoiceUser) {
    if (session.role != "teacher" && session.role != "admin") {
        ScreenBody(title = "VoteCast", subtitle = "Teacher and admin tools") {
            Text("You do not have access to VoteCast in this account role.")
        }
        return
    }

    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var optionOne by remember { mutableStateOf("") }
    var optionTwo by remember { mutableStateOf("") }
    var optionThree by remember { mutableStateOf("") }
    var startAt by remember { mutableStateOf("") }
    var endAt by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(true) }
    var polls by remember { mutableStateOf<List<WildChoicePoll>>(emptyList()) }
    var message by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    suspend fun refresh() {
        loading = true
        message = ""
        try {
            polls = repository.listPolls(session.accessToken)
        } catch (failure: Exception) {
            message = failure.message ?: "Unable to load polls."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(session.accessToken) {
        refresh()
    }

    ScreenBody(title = "VoteCast", subtitle = "Create and review polls") {
        SectionCard(title = "Create Poll") {
            OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Poll Title") }, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedTextField(value = optionOne, onValueChange = { optionOne = it }, label = { Text("Option 1") }, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedTextField(value = optionTwo, onValueChange = { optionTwo = it }, label = { Text("Option 2") }, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedTextField(value = optionThree, onValueChange = { optionThree = it }, label = { Text("Option 3") }, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedTextField(value = startAt, onValueChange = { startAt = it }, label = { Text("Start At (ISO-8601)") }, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedTextField(value = endAt, onValueChange = { endAt = it }, label = { Text("End At (ISO-8601)") }, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(12.dp))

            Button(
                onClick = {
                    scope.launch {
                        try {
                            val options = listOf(optionOne.trim(), optionTwo.trim(), optionThree.trim()).filter { it.isNotBlank() }
                            if (title.isBlank() || options.size < 2 || startAt.isBlank() || endAt.isBlank()) {
                                throw IllegalStateException("Please complete the title, at least two options, and both dates.")
                            }

                            repository.createPoll(
                                token = session.accessToken,
                                user = session,
                                title = title.trim(),
                                description = description.trim(),
                                options = options,
                                startAt = startAt.trim(),
                                endAt = endAt.trim()
                            )

                            title = ""
                            description = ""
                            optionOne = ""
                            optionTwo = ""
                            optionThree = ""
                            startAt = ""
                            endAt = ""
                            refresh()
                        } catch (failure: Exception) {
                            message = failure.message ?: "Unable to create poll."
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Create VoteCast Poll")
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        when {
            loading -> LoadingInline()
            message.isNotBlank() -> Text(message, color = MaterialTheme.colorScheme.error)
            polls.isEmpty() -> Text("No polls scheduled yet.")
            else -> {
                SectionCard(title = "Scheduled Polls") {
                    polls.forEach { poll ->
                        PollPreviewCard(poll)
                        Spacer(modifier = Modifier.height(12.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun ResultScreen(repository: WildChoiceRepository, session: WildChoiceUser) {
    var loading by remember { mutableStateOf(true) }
    var snapshot by remember { mutableStateOf<WildChoiceSnapshot?>(null) }
    var message by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    suspend fun refresh() {
        loading = true
        message = ""
        try {
            snapshot = repository.loadSnapshot(session.accessToken)
        } catch (failure: Exception) {
            message = failure.message ?: "Unable to load results."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(session.accessToken) {
        refresh()
    }

    ScreenBody(title = "Result", subtitle = "Closed polls and winners") {
        OutlinedButton(onClick = { scope.launch { refresh() } }) {
            Text("Refresh")
        }

        Spacer(modifier = Modifier.height(16.dp))

        when {
            loading -> LoadingInline()
            message.isNotBlank() -> Text(message, color = MaterialTheme.colorScheme.error)
            snapshot == null -> Text("No results available.")
            else -> {
                val closedPolls = snapshot!!.polls.filter { statusForPoll(it) == "closed" }
                if (closedPolls.isEmpty()) {
                    Text("No closed polls available yet.")
                } else {
                    closedPolls.forEach { poll ->
                        PollSummaryCard(summaryForPoll(poll, snapshot!!.votes))
                        Spacer(modifier = Modifier.height(12.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun ProfileScreen(session: WildChoiceUser, onLogout: () -> Unit) {
    ScreenBody(title = "Profile", subtitle = "Account details and session") {
        SectionCard(title = "Account") {
            Text("Username: ${session.username}", color = DarkGray)
            Text("Email: ${session.email}", color = DarkGray)
            Text("Role: ${session.role.replaceFirstChar { it.uppercaseChar() }}", color = AccentOrange, fontWeight = FontWeight.Bold)
            Text("Created: ${session.accountCreated.ifBlank { "N/A" }}", color = DarkGray)
        }

        Spacer(modifier = Modifier.height(16.dp))

        Button(
            onClick = onLogout,
            modifier = Modifier.fillMaxWidth(),
            colors = androidx.compose.material3.ButtonDefaults.buttonColors(
                containerColor = PrimaryMaroon,
                contentColor = White
            )
        ) {
            Text("Logout", fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun UserVerificationScreen(repository: WildChoiceRepository, session: WildChoiceUser) {
    if (session.role != "admin") {
        ScreenBody(title = "User Verification", subtitle = "Admin management") {
            Text("Only admins can access this section.")
        }
        return
    }

    var loading by remember { mutableStateOf(true) }
    var profiles by remember { mutableStateOf<List<WildChoiceProfile>>(emptyList()) }
    var message by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    suspend fun refresh() {
        loading = true
        message = ""
        try {
            profiles = repository.listProfiles(session.accessToken)
                .filterNot { it.email.equals(WildChoiceRepository.DEFAULT_ADMIN_EMAIL, ignoreCase = true) }
        } catch (failure: Exception) {
            message = failure.message ?: "Unable to load users."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(session.accessToken) {
        refresh()
    }

    ScreenBody(title = "User Verification", subtitle = "Promote or demote users") {
        when {
            loading -> LoadingInline()
            message.isNotBlank() -> Text(message, color = MaterialTheme.colorScheme.error)
            profiles.isEmpty() -> Text("No users found. Register users first to manage roles.")
            else -> {
                val students = profiles.filter { it.role == "student" }
                val teachers = profiles.filter { it.role == "teacher" }

                SectionCard(title = "Students (${students.size})") {
                    students.forEach { profile ->
                        VerificationCard(
                            profile = profile,
                            actionLabel = "Promote to Teacher",
                            onAction = {
                                scope.launch {
                                    try {
                                        repository.updateRole(session.accessToken, profile.id, "teacher")
                                        refresh()
                                    } catch (failure: Exception) {
                                        message = failure.message ?: "Unable to update role."
                                    }
                                }
                            }
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                SectionCard(title = "Teachers (${teachers.size})") {
                    teachers.forEach { profile ->
                        VerificationCard(
                            profile = profile,
                            actionLabel = "Demote to Student",
                            onAction = {
                                scope.launch {
                                    try {
                                        repository.updateRole(session.accessToken, profile.id, "student")
                                        refresh()
                                    } catch (failure: Exception) {
                                        message = failure.message ?: "Unable to update role."
                                    }
                                }
                            }
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun ScreenBody(title: String, subtitle: String, content: @Composable () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(LightGray)
            .verticalScroll(rememberScrollState())
            .padding(20.dp)
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold,
            color = PrimaryMaroon
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(text = subtitle, color = DarkGray)
        Spacer(modifier = Modifier.height(20.dp))
        content()
    }
}

@Composable
private fun SectionCard(title: String, content: @Composable ColumnScope.() -> Unit) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .border(4.dp, PrimaryMaroon, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = White),
        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = PrimaryMaroon
            )
            Spacer(modifier = Modifier.height(12.dp))
            content()
        }
    }
}

@Composable
private fun StatCard(label: String, value: String, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = White),
        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(text = label, color = DarkGray, fontSize = MaterialTheme.typography.bodySmall.fontSize)
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = PrimaryMaroon
            )
        }
    }
}

@Composable
private fun PollPreviewCard(poll: WildChoicePoll) {
    Card(
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(text = poll.title, fontWeight = FontWeight.Bold, color = PrimaryMaroon)
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = poll.description.ifBlank { "No description provided." },
                color = DarkGray,
                fontSize = MaterialTheme.typography.bodySmall.fontSize
            )
            Spacer(modifier = Modifier.height(8.dp))
            Text(text = "Starts: ${poll.startAt.ifBlank { "N/A" }}", fontSize = MaterialTheme.typography.bodySmall.fontSize)
            Text(text = "Ends: ${poll.endAt.ifBlank { "N/A" }}", fontSize = MaterialTheme.typography.bodySmall.fontSize)
        }
    }
}

@Composable
private fun PollSummaryCard(summary: WildChoiceSummary) {
    Card(
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(text = summary.poll.title, fontWeight = FontWeight.Bold, color = PrimaryMaroon)
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = summary.poll.description.ifBlank { "No description provided." },
                color = DarkGray,
                fontSize = MaterialTheme.typography.bodySmall.fontSize
            )
            Spacer(modifier = Modifier.height(8.dp))
            Text(text = "Winner: ${summary.winner ?: "No votes cast"}", color = AccentOrange, fontWeight = FontWeight.Bold)
            Text(text = "Total votes: ${summary.totalVotes}", color = DarkGray)
            Spacer(modifier = Modifier.height(12.dp))
            summary.counts.forEach { (option, count) ->
                Text(text = "$option - $count votes", fontSize = MaterialTheme.typography.bodySmall.fontSize)
                Spacer(modifier = Modifier.height(4.dp))
            }
        }
    }
}

@Composable
private fun VerificationCard(profile: WildChoiceProfile, actionLabel: String, onAction: () -> Unit) {
    Card(
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(text = profile.username, fontWeight = FontWeight.Bold, color = PrimaryMaroon)
            Text(text = profile.email, color = DarkGray, fontSize = MaterialTheme.typography.bodySmall.fontSize)
            Text(
                text = "Role: ${profile.role}",
                color = AccentOrange,
                fontWeight = FontWeight.Bold,
                fontSize = MaterialTheme.typography.bodySmall.fontSize
            )
            Spacer(modifier = Modifier.height(10.dp))
            Button(
                onClick = onAction,
                colors = androidx.compose.material3.ButtonDefaults.buttonColors(
                    containerColor = PrimaryMaroon,
                    contentColor = White
                )
            ) {
                Text(actionLabel)
            }
        }
    }
}

@Composable
private fun LoadingInline() {
    Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
    }
}

@Composable
private fun DrawerIcon(@DrawableRes iconRes: Int, label: String) {
    Image(
        painter = painterResource(id = iconRes),
        contentDescription = label,
        modifier = Modifier.size(20.dp),
        contentScale = ContentScale.Fit
    )
}

private fun menuItemsForRole(role: String): List<DrawerItem> {
    return when (role.lowercase()) {
        "teacher" -> listOf(
            DrawerItem(WildChoiceScreen.DASHBOARD, "Dashboard", R.drawable.home),
            DrawerItem(WildChoiceScreen.VOTE_CAST, "VoteCast", R.drawable.vote_poll),
            DrawerItem(WildChoiceScreen.RESULT, "Result", R.drawable.result),
            DrawerItem(WildChoiceScreen.PROFILE, "Profile", R.drawable.profile)
        )
        "admin" -> listOf(
            DrawerItem(WildChoiceScreen.DASHBOARD, "Dashboard", R.drawable.home),
            DrawerItem(WildChoiceScreen.USER_VERIFICATION, "User Verification", R.drawable.verified_user),
            DrawerItem(WildChoiceScreen.VOTE_CAST, "VoteCast", R.drawable.vote_poll),
            DrawerItem(WildChoiceScreen.RESULT, "Result", R.drawable.result),
            DrawerItem(WildChoiceScreen.PROFILE, "Profile", R.drawable.profile)
        )
        else -> listOf(
            DrawerItem(WildChoiceScreen.DASHBOARD, "Dashboard", R.drawable.home),
            DrawerItem(WildChoiceScreen.VOTING_POLL, "Voting Poll", R.drawable.vote_poll),
            DrawerItem(WildChoiceScreen.RESULT, "Result", R.drawable.result),
            DrawerItem(WildChoiceScreen.PROFILE, "Profile", R.drawable.profile)
        )
    }
}

private fun screenTitle(screen: WildChoiceScreen): String {
    return when (screen) {
        WildChoiceScreen.DASHBOARD -> "Dashboard"
        WildChoiceScreen.VOTING_POLL -> "Voting Poll"
        WildChoiceScreen.VOTE_CAST -> "VoteCast"
        WildChoiceScreen.RESULT -> "Result"
        WildChoiceScreen.PROFILE -> "Profile"
        WildChoiceScreen.USER_VERIFICATION -> "User Verification"
    }
}

private fun statusForPoll(poll: WildChoicePoll, referenceMillis: Long = System.currentTimeMillis()): String {
    val startMillis = parseIsoMillis(poll.startAt)
    val endMillis = parseIsoMillis(poll.endAt)

    return when {
        startMillis != null && referenceMillis < startMillis -> "upcoming"
        endMillis != null && referenceMillis > endMillis -> "closed"
        else -> "active"
    }
}

private fun summaryForPoll(poll: WildChoicePoll, votes: List<WildChoiceVote>): WildChoiceSummary {
    val pollVotes = votes.filter { it.pollId == poll.id }
    val counts = poll.options.map { option -> option to pollVotes.count { it.option == option } }
    val winner = counts.maxByOrNull { it.second }?.takeIf { it.second > 0 }?.first

    return WildChoiceSummary(
        poll = poll,
        totalVotes = pollVotes.size,
        counts = counts,
        winner = winner
    )
}

private fun parseIsoMillis(value: String): Long? {
    return runCatching {
        if (value.isBlank()) null else java.time.Instant.parse(value).toEpochMilli()
    }.getOrNull()
}
