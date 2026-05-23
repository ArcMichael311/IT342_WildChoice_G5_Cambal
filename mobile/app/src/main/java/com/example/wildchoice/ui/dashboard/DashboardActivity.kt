package com.example.wildchoice.ui.dashboard

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.view.animation.AlphaAnimation
import android.widget.Button
import android.widget.LinearLayout
import android.widget.FrameLayout
import androidx.appcompat.app.AppCompatActivity
import com.example.wildchoice.MainActivity
import com.example.wildchoice.R
import com.example.wildchoice.WildChoiceSessionStore

class DashboardActivity : AppCompatActivity() {
    private lateinit var navigationDrawer: LinearLayout
    private lateinit var drawerOverlay: View
    private lateinit var menuButton: Button
    private lateinit var contentContainer: FrameLayout
    
    private var isDrawerOpen = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_dashboard)
        
        navigationDrawer = findViewById(R.id.navigationDrawer)
        drawerOverlay = findViewById(R.id.drawerOverlay)
        menuButton = findViewById(R.id.menuButton)
        contentContainer = findViewById(R.id.contentContainer)
        
        menuButton.setOnClickListener { toggleDrawer() }
        drawerOverlay.setOnClickListener { closeDrawer() }
        
        // Setup navigation items
        setupNavigation()
        
        // Load default content
        if (savedInstanceState == null) {
            showDashboardContent()
        }
    }

    private fun setupNavigation() {
        findViewById<LinearLayout>(R.id.dashboardItem).setOnClickListener { 
            showDashboardContent()
            closeDrawer()
        }
        
        findViewById<LinearLayout>(R.id.votingPollsItem).setOnClickListener {
            // TODO: Show voting polls
            closeDrawer()
        }
        
        findViewById<LinearLayout>(R.id.profileItem).setOnClickListener {
            // TODO: Show profile
            closeDrawer()
        }
        
        findViewById<LinearLayout>(R.id.logoutItem).setOnClickListener {
            logout()
        }
    }

    private fun showDashboardContent() {
        // TODO: Load dashboard fragment or content
    }

    private fun toggleDrawer() {
        if (isDrawerOpen) {
            closeDrawer()
        } else {
            openDrawer()
        }
    }

    private fun openDrawer() {
        isDrawerOpen = true
        navigationDrawer.visibility = View.VISIBLE
        drawerOverlay.visibility = View.VISIBLE
        
        val fadeIn = AlphaAnimation(0.0f, 0.5f)
        fadeIn.duration = 300
        drawerOverlay.startAnimation(fadeIn)
    }

    private fun closeDrawer() {
        isDrawerOpen = false
        navigationDrawer.visibility = View.GONE
        drawerOverlay.visibility = View.GONE
    }

    private fun logout() {
        WildChoiceSessionStore.clear(this)
        val intent = Intent(this, MainActivity::class.java)
        intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        startActivity(intent)
        finish()
    }
}
