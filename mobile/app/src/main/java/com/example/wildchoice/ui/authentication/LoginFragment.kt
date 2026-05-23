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
import com.example.wildchoice.WildChoiceSessionStore
import kotlinx.coroutines.launch

class LoginFragment : Fragment() {
    private lateinit var repository: WildChoiceRepository
    private lateinit var emailInput: EditText
    private lateinit var passwordInput: EditText
    private lateinit var loginButton: Button
    private lateinit var errorMessage: TextView
    private lateinit var registerLink: TextView
    
    private var isLoading = false

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        return inflater.inflate(R.layout.fragment_login, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        
        repository = WildChoiceRepository()
        
        emailInput = view.findViewById(R.id.emailInput)
        passwordInput = view.findViewById(R.id.passwordInput)
        loginButton = view.findViewById(R.id.loginButton)
        errorMessage = view.findViewById(R.id.errorMessage)
        registerLink = view.findViewById(R.id.registerLink)
        
        loginButton.setOnClickListener { handleLogin() }
        registerLink.setOnClickListener { navigateToRegister() }
    }

    private fun handleLogin() {
        if (isLoading) return
        
        val email = emailInput.text.toString().trim()
        val password = passwordInput.text.toString()
        
        if (!email.contains("@")) {
            showError("Please enter a valid email")
            return
        }
        
        if (password.isEmpty()) {
            showError("Please enter your password")
            return
        }
        
        isLoading = true
        loginButton.isEnabled = false
        
        lifecycleScope.launch {
            try {
                val user = repository.login(email, password)
                WildChoiceSessionStore.save(requireContext(), user)
                
                // Navigate to dashboard
                (activity as? AuthListener)?.onLoginSuccess(user)
            } catch (e: Exception) {
                Log.e("LoginFragment", "Login failed: ${e.message}", e)
                showError(e.message ?: "Login failed")
            } finally {
                isLoading = false
                loginButton.isEnabled = true
            }
        }
    }

    private fun navigateToRegister() {
        (activity as? AuthListener)?.onNavigateToRegister()
    }

    private fun showError(message: String) {
        errorMessage.text = message
        errorMessage.visibility = View.VISIBLE
    }

    private fun clearError() {
        errorMessage.visibility = View.GONE
    }

    interface AuthListener {
        fun onLoginSuccess(user: Any)
        fun onNavigateToRegister()
    }
}
