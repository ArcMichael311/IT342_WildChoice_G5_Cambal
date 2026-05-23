package com.example.wildchoice

import android.content.Intent
import android.os.Bundle
import android.util.Log
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.example.wildchoice.ui.authentication.LoginFragment
import com.example.wildchoice.ui.dashboard.DashboardActivity
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity(), LoginFragment.AuthListener {
    private lateinit var repository: WildChoiceRepository

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        
        repository = WildChoiceRepository()
        
        if (!repository.hasConfiguration()) {
            Log.e("MainActivity", "Supabase not configured")
            // TODO: Show configuration error
            return
        }
        
        // Check for existing session
        lifecycleScope.launch {
            val user = repository.restoreSession(this@MainActivity)
            if (user != null) {
                // User has valid session, go to dashboard
                navigateToDashboard()
            } else {
                // No session, show login
                showLoginFragment()
            }
        }
    }

    private fun showLoginFragment() {
        val transaction = supportFragmentManager.beginTransaction()
        transaction.replace(R.id.fragment_container, LoginFragment())
        transaction.addToBackStack(null)
        transaction.commit()
    }

    private fun navigateToDashboard() {
        val intent = Intent(this, DashboardActivity::class.java)
        startActivity(intent)
        finish()
    }

    override fun onLoginSuccess(user: Any) {
        navigateToDashboard()
    }

    override fun onNavigateToRegister() {
        val transaction = supportFragmentManager.beginTransaction()
        transaction.replace(R.id.fragment_container, com.example.wildchoice.ui.authentication.RegisterFragment())
        transaction.addToBackStack(null)
        transaction.commit()
    }
}

