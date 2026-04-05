import React, { useState } from 'react';
import './Auth.css';
import { supabase } from '../../config/supabaseClient';

function Login() {
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { data: authData, error: loginError } = await supabase.auth.signInWithPassword({
        email: formData.email,
        password: formData.password
      });

      if (loginError) {
        setError(loginError.message || 'Login failed');
        return;
      }

      const metadataUsername = authData.user.user_metadata?.username || authData.user.email.split('@')[0];
      const metadataRole = authData.user.user_metadata?.role || '';
      let resolvedUsername = metadataUsername;
      let role = metadataRole || 'student';

      // Current profile row (id-based)
      const { data: profileData } = await supabase
        .from('profiles')
        .select('username, role')
        .eq('id', authData.user.id)
        .maybeSingle();

      if (profileData?.username) {
        resolvedUsername = profileData.username;
      }
      if (profileData?.role) {
        role = profileData.role;
      }

      // Legacy profile rows sometimes used email as key path.
      if ((!profileData?.role || !profileData?.username) && authData.user.email) {
        const { data: emailProfileData } = await supabase
          .from('profiles')
          .select('username, role')
          .eq('email', authData.user.email)
          .maybeSingle();

        if (emailProfileData?.username && !profileData?.username) {
          resolvedUsername = emailProfileData.username;
        }
        if (emailProfileData?.role && !profileData?.role) {
          role = emailProfileData.role;
        }
      }

      // Legacy accounts may have role in users table.
      if (authData.user.email && !profileData?.role) {
        const { data: legacyUserData } = await supabase
          .from('users')
          .select('username, role')
          .eq('email', authData.user.email)
          .maybeSingle();

        if (legacyUserData?.username && !profileData?.username) {
          resolvedUsername = legacyUserData.username;
        }
        if (legacyUserData?.role) {
          role = legacyUserData.role;
        }
      }

      if ((authData.user.email || '').toLowerCase() === 'cit.admin@cit.edu') {
        role = 'admin';
      }

      const existingMetadataRole = authData.user.user_metadata?.role || '';
      const existingMetadataUsername = authData.user.user_metadata?.username || '';
      if (existingMetadataRole !== role || existingMetadataUsername !== resolvedUsername) {
        await supabase.auth.updateUser({
          data: {
            ...authData.user.user_metadata,
            role,
            username: resolvedUsername
          }
        });
      }

      await supabase.from('profiles').upsert({
        id: authData.user.id,
        email: authData.user.email,
        username: resolvedUsername,
        role,
        created_at: authData.user.created_at || new Date().toISOString()
      });

      localStorage.setItem('token', authData.session.access_token);
      localStorage.setItem('user', JSON.stringify({
        userId: authData.user.id,
        username: resolvedUsername,
        email: authData.user.email,
        role,
        accountCreated: authData.user.created_at || ''
      }));
      
      // Redirect to dashboard
      window.location.href = '/dashboard';
    } catch (err) {
      console.error('Login request failed', err);
      setError('Network error. Could not reach server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Login</h2>
        <form onSubmit={handleSubmit}>
          {error && <div className="error-message">{error}</div>}
          
          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              required
              placeholder="Enter your email"
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
              placeholder="Enter your password"
            />
          </div>

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <p className="auth-link">
          Don't have an account? <a href="/register">Register here</a>
        </p>
      </div>
    </div>
  );
}

export default Login;
