import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../../config/supabaseClient';
import './Profile.css';

function Profile({ user, setUser }) {
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const avatarObjectUrlRef = useRef('');

  const getDefaultAvatarUrl = (nameOrEmail) =>
    `https://ui-avatars.com/api/?name=${encodeURIComponent(nameOrEmail)}&background=4a0000&color=fff`;

  const getSignedAvatarUrl = async (avatarPath) => {
    if (!avatarPath) {
      return '';
    }

    const { data, error } = await supabase.storage
      .from('profile-images')
      .createSignedUrl(avatarPath, 60 * 60);

    if (error) {
      return '';
    }

    return data?.signedUrl || '';
  };

  const getAvatarBlobUrl = async (avatarPath) => {
    if (!avatarPath) {
      return '';
    }

    const { data, error } = await supabase.storage
      .from('profile-images')
      .download(avatarPath);

    if (error || !data) {
      return '';
    }

    return URL.createObjectURL(data);
  };

  const handlePasswordInputChange = (event) => {
    const { name, value } = event.target;
    setPasswordForm((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setProfileMessage('');

    if (!passwordForm.currentPassword || !passwordForm.newPassword || !passwordForm.confirmPassword) {
      setProfileMessage('Please fill out all password fields.');
      return;
    }

    if (passwordForm.newPassword.length < 6) {
      setProfileMessage('New password must be at least 6 characters.');
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setProfileMessage('Passwords do not match.');
      return;
    }

    setChangingPassword(true);

    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: passwordForm.currentPassword
      });

      if (authError) {
        setProfileMessage('Current password is incorrect.');
        return;
      }

      const { error } = await supabase.auth.updateUser({
        password: passwordForm.newPassword
      });

      if (error) {
        setProfileMessage(error.message || 'Unable to change password.');
        return;
      }

      setPasswordForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
      setShowPasswordForm(false);
      setProfileMessage('Password changed successfully.');
    } catch (error) {
      console.error('Password update failed', error);
      setProfileMessage('Unable to change password. Please try again.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleAvatarUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !user) {
      return;
    }

    setProfileMessage('');

    if (!file.type.startsWith('image/')) {
      setProfileMessage('Please select a valid image file.');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setProfileMessage('Image size must be 2MB or less.');
      return;
    }

    setUploadingAvatar(true);

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `${user.userId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('profile-images')
        .upload(filePath, file, { upsert: true });

      if (uploadError) {
        setProfileMessage(uploadError.message || 'Failed to upload profile image.');
        return;
      }

      const { data: publicUrlData } = supabase.storage
        .from('profile-images')
        .getPublicUrl(filePath);

      const avatarUrl = publicUrlData.publicUrl;

      const { error: updateError } = await supabase.auth.updateUser({
        data: {
          username: user.username,
          avatar_url: avatarUrl,
          avatar_path: filePath
        }
      });

      if (updateError) {
        setProfileMessage(updateError.message || 'Image uploaded but profile update failed.');
        return;
      }

      const updatedUser = {
        ...user,
        avatarPath: filePath,
        avatarUrl: ''
      };

      const blobAvatarUrl = await getAvatarBlobUrl(filePath);
      if (avatarObjectUrlRef.current) {
        URL.revokeObjectURL(avatarObjectUrlRef.current);
      }

      if (blobAvatarUrl) {
        avatarObjectUrlRef.current = blobAvatarUrl;
        updatedUser.avatarUrl = blobAvatarUrl;
      }

      const signedUrl = await getSignedAvatarUrl(filePath);
      if (!updatedUser.avatarUrl && signedUrl) {
        updatedUser.avatarUrl = signedUrl;
      } else if (!updatedUser.avatarUrl) {
        updatedUser.avatarUrl = avatarUrl;
        setProfileMessage('Uploaded, but image may not show for private bucket without SELECT policy.');
      }

      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setProfileMessage('');
    } catch (error) {
      console.error('Avatar upload failed', error);
      setProfileMessage('Upload failed. Please try again.');
    } finally {
      setUploadingAvatar(false);
      event.target.value = '';
    }
  };

  useEffect(() => {
    return () => {
      if (avatarObjectUrlRef.current) {
        URL.revokeObjectURL(avatarObjectUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!user) {
      return;
    }

    setShowPasswordForm(false);
    setPasswordForm({
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    });
    setProfileMessage('');
  }, [user]);

  if (!user) {
    return null;
  }

  return (
    <div className="content-section">
      <h2>Profile</h2>
      <div className="profile-layout">
        <div className="profile-avatar-section">
          <img
            className="profile-avatar"
            src={user.avatarUrl || getDefaultAvatarUrl(user.username || user.email)}
            alt="Profile"
            onError={(event) => {
              event.currentTarget.src = getDefaultAvatarUrl(user.username || user.email);
            }}
          />
          <label className="btn-action profile-upload-btn" htmlFor="profileImageInput">
            {uploadingAvatar ? 'Uploading...' : 'Upload Profile Image'}
          </label>
          <input
            id="profileImageInput"
            className="profile-upload-input"
            type="file"
            accept="image/*"
            onChange={handleAvatarUpload}
            disabled={uploadingAvatar}
          />
          <p className="profile-hint">Allowed file types: image only, max 2MB.</p>
        </div>

        <div className="profile-right-panel">
          <div className="profile-info-card">
            <div className="profile-info-row">
              <span className="profile-info-label">Email:</span>
              <span className="profile-info-value">{user.email}</span>
            </div>
            <div className="profile-info-row">
              <span className="profile-info-label">Username:</span>
              <span className="profile-info-value">{user.username || 'N/A'}</span>
            </div>
            <div className="profile-info-row">
              <span className="profile-info-label">Account Created:</span>
              <span className="profile-info-value">
                {user.accountCreated ? new Date(user.accountCreated).toLocaleDateString() : 'N/A'}
              </span>
            </div>
            <div className="profile-info-row">
              <span className="profile-info-label">Role:</span>
              <span className="profile-info-value">{user.role || 'student'}</span>
            </div>

            <button
              type="button"
              className="btn-action password-toggle-btn"
              onClick={() => {
                setProfileMessage('');
                setShowPasswordForm((prev) => !prev);
              }}
            >
              Change Password
            </button>
          </div>

          {showPasswordForm && (
            <form className="password-form" onSubmit={handlePasswordChange}>
              <h3>Change Password</h3>
              <div className="password-field-group">
                <label htmlFor="currentPassword">Current Password</label>
                <input
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  value={passwordForm.currentPassword}
                  onChange={handlePasswordInputChange}
                  placeholder="Enter current password"
                />
              </div>
              <div className="password-field-group">
                <label htmlFor="newPassword">New Password</label>
                <input
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={handlePasswordInputChange}
                  placeholder="Enter new password"
                />
              </div>
              <div className="password-field-group">
                <label htmlFor="confirmPassword">Confirm New Password</label>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={handlePasswordInputChange}
                  placeholder="Confirm new password"
                />
              </div>
              <div className="password-actions">
                <button type="submit" className="btn-action" disabled={changingPassword}>
                  {changingPassword ? 'Updating...' : 'Save New Password'}
                </button>
                <button
                  type="button"
                  className="btn-action password-cancel-btn"
                  onClick={() => {
                    setShowPasswordForm(false);
                    setProfileMessage('');
                    setPasswordForm({
                      currentPassword: '',
                      newPassword: '',
                      confirmPassword: ''
                    });
                  }}
                  disabled={changingPassword}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
      {profileMessage && <p className="profile-message">{profileMessage}</p>}
    </div>
  );
}

export default Profile;