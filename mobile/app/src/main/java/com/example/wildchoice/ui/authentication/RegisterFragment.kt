package com.example.wildchoice.ui.authentication

import android.os.Bundle
import android.util.Log
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.example.wildchoice.R
import com.example.wildchoice.WildChoiceRepository
import kotlinx.coroutines.launch

class RegisterFragment : Fragment() {
    private lateinit var repository: WildChoiceRepository
    private lateinit var usernameInput: EditText
    private lateinit var emailInput: EditText
    private lateinit var passwordInput: EditText
    private lateinit var confirmPasswordInput: EditText
    private lateinit var registerButton: Button
    private lateinit var errorMessage: TextView
    private lateinit var loginLink: TextView
    
    private var isLoading = false

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        return inflater.inflate(R.layout.fragment_register, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        
        repository = WildChoiceRepository()
        
        usernameInput = view.findViewById(R.id.usernameInput)
        emailInput = view.findViewById(R.id.emailInput)
        passwordInput = view.findViewById(R.id.passwordInput)
        confirmPasswordInput = view.findViewById(R.id.confirmPasswordInput)
        registerButton = view.findViewById(R.id.registerButton)
        errorMessage = view.findViewById(R.id.errorMessage)
        loginLink = view.findViewById(R.id.loginLink)
        
        registerButton.setOnClickListener { handleRegister() }
        loginLink.setOnClickListener { navigateToLogin() }
    }

    private fun handleRegister() {
        if (isLoading) return
        
        val username = usernameInput.text.toString().trim()
        val email = emailInput.text.toString().trim()
        val password = passwordInput.text.toString()
        val confirmPassword = confirmPasswordInput.text.toString()
        
        if (username.isEmpty()) {
            showError("Please enter a username")
            return
        }
        
        if (!email.contains("@")) {
            showError("Please enter a valid email")
            return
        }
        
        if (password.isEmpty()) {
            showError("Please enter a password")
            return
        }
        
        if (password.length < 6) {
            showError("Password must be at least 6 characters")
            return
        }
        
        if (password != confirmPassword) {
            showError("Passwords do not match")
            return
        }
        
        isLoading = true
        registerButton.isEnabled = false
        
        lifecycleScope.launch {
            try {
                val user = repository.register(username, email, password)
                // If we get here, registration succeeded with session
                (activity as? LoginFragment.AuthListener)?.onLoginSuccess(user)
            } catch (e: Exception) {
                Log.e("RegisterFragment", "Register failed: ${e.message}", e)
                val errorMsg = e.message ?: "Registration failed"
                // Check if it's the email confirmation message
                if (errorMsg.contains("Check your email", ignoreCase = true)) {
                    showError("$errorMsg\n\nPlease verify your email and then login.")
                    // Auto-navigate to login after showing message
                    view?.postDelayed({ navigateToLogin() }, 3000)
                } else {
                    showError(errorMsg)
                }
            } finally {
                isLoading = false
                registerButton.isEnabled = true
            }
        }
    }

    private fun navigateToLogin() {
        (activity as? LoginFragment.AuthListener)?.onNavigateToRegister()
    }

    private fun showError(message: String) {
        errorMessage.text = message
        errorMessage.visibility = View.VISIBLE
    }

    private fun clearError() {
        errorMessage.visibility = View.GONE
    }
}
