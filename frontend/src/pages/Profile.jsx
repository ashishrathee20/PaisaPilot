import React, { memo, useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, LifeBuoy, LogOut, Mail, ShieldCheck, User } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { API_BASE, getToken } from "../lib/api";
import { Button, Card, CardHeader, Dialog, Field, Input, PageHeader, Skeleton } from "../components/ui";

const BASE_URL = API_BASE;

function PasswordBox({ showField, onToggle, ...props }) {
  return (
    <div className="relative">
      <Input type={showField ? "text" : "password"} className="pr-10" {...props} />
      <button
        type="button"
        onClick={onToggle}
        disabled={props.disabled}
        aria-label={showField ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-ink-3 hover:text-ink"
      >
        {showField ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

// Defined outside Profile so typing doesn't remount the input and lose focus
const PasswordInput = memo(({ name, label, value, error, showField, onToggle, onChange, disabled, autoComplete }) => (
  <Field label={label} error={error}>
    <PasswordBox name={name} value={value} onChange={onChange} disabled={disabled} showField={showField} onToggle={onToggle} autoComplete={autoComplete} />
  </Field>
));
PasswordInput.displayName = "PasswordInput";

const Profile = ({onUpdateProfile, onLogout }) => {
  const navigate = useNavigate();
  const [user, setUser] = useState({
    name: "",
    email: "",
    joinDate: "",
  });
  const [editMode, setEditMode] = useState(false);
  const [tempUser, setTempUser] = useState({ ...user });
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordData, setPasswordData] = useState({
    current: "",
    new: "",
    confirm: "", //same as new password
  });
  const [showPassword, setShowPassword] = useState({
    current: false,
    new: false,
    confirm: false,
  });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const getAuthToken = useCallback(() => getToken(), []);

  // API request
  const handleApiRequest = useCallback(
    async (method, endpoint, data = null) => {
      const token = getAuthToken();
      if (!token) {
        navigate("/login");
        return null;
      }

      try {
        setLoading(true);
        const config = {
          method,
          url: `${BASE_URL}${endpoint}`,
          headers: { Authorization: `Bearer ${token}` },
        };
        if (data) config.data = data;
        const response = await axios(config);
        return response.data;
      } catch (error) {
        console.error(`${method} request error:`, error);
        if (error.response?.status === 401) {
          navigate("/login");
        }
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [getAuthToken, navigate],
  );

  // to fetch current user
  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const data = await handleApiRequest("get", "/user/me");
        if (data) {
          const userData = data.user || data;
          setUser(userData);
          setTempUser(userData);
        }
      } catch {
        toast.error("Failed to load user data");
      }
    };
    fetchUserData();
  }, [handleApiRequest]);

  // Input change handlers
  const handleInputChange = useCallback((e) => {
    const { name, value } = e.target;
    setTempUser((prev) => ({ ...prev, [name]: value }));
  }, []);

  const handlePasswordChange = useCallback((e) => {
    const { name, value } = e.target;
    setPasswordData((prev) => ({ ...prev, [name]: value }));
    // Clear error for this field when user starts typing
    setPasswordErrors((prev) => ({ ...prev, [name]: "" }));
  }, []);

  // Password visibility toggle
  const togglePasswordVisibility = useCallback((field) => {
    setShowPassword((prev) => ({ ...prev, [field]: !prev[field] }));
  }, []);

  // save profile
// save profile
  const handleSaveProfile = async () => {
    try {
      const data = await handleApiRequest("put", "/user/profile", tempUser);
      if (data) {
        const updatedUser = data.user || data;
        setUser(updatedUser);
        setTempUser(updatedUser);
        setEditMode(false);
        onUpdateProfile?.(updatedUser);
        toast.success("Profile updated successfully!");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update profile");
    }
  };

  const handleCancelEdit = useCallback(() => {
    setTempUser(user);
    setEditMode(false);
  }, [user]);

  // Password validation
  const validatePassword = useCallback(() => {
    const errors = {};
    if (!passwordData.current) errors.current = "Current password is required";
    if (!passwordData.new) {
      errors.new = "New password is required";
    } else if (passwordData.new.length < 8) {
      errors.new = "Password must be at least 8 characters";
    }
    if (passwordData.new !== passwordData.confirm) {
      errors.confirm = "Passwords do not match";
    }
    setPasswordErrors(errors);
    return Object.keys(errors).length === 0;
  }, [passwordData]);

  // to change password
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!validatePassword()) return;

    try {
      await handleApiRequest("put", "/user/password", {
        currentPassword: passwordData.current,
        newPassword: passwordData.new,
      });

      toast.success("Password changed successfully!");
      setShowPasswordModal(false);
      setPasswordData({ current: "", new: "", confirm: "" });
      setPasswordErrors({});

      // reset password visiblility
      setShowPassword({ current: false, new: false, confirm: false });
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to change password");
    }
  };

  const handleLogout = useCallback(() => onLogout?.(), [onLogout]);

  const closePasswordModal = useCallback(() => {
    if (!loading) {
      setShowPasswordModal(false);
      setPasswordData({ current: "", new: "", confirm: "" });
      setPasswordErrors({});

      // reset password visiblility
      setShowPassword({ current: false, new: false, confirm: false });
    }
  }, [loading]);

  const initial = (user.name || "U").charAt(0).toUpperCase();
  const joined = user.createdAt ? new Date(user.createdAt).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : null;

  return (
    <>
      <PageHeader title="Profile" description="Your personal details and account security." />

      <Card className="mb-5 flex flex-wrap items-center gap-4 p-5">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-navy text-xl font-bold text-white dark:bg-brand-soft dark:text-brand-ink" aria-hidden>
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          {user.name ? <p className="truncate text-lg font-semibold text-ink">{user.name}</p> : <Skeleton className="h-6 w-40" />}
          <p className="truncate text-sm text-ink-3">
            {user.email}
            {joined && ` · Member since ${joined}`}
          </p>
        </div>
        <Button variant="secondary" icon={LogOut} onClick={handleLogout}>
          Log out
        </Button>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card aria-labelledby="pi-title">
          <CardHeader
            id="pi-title"
            icon={User}
            title="Personal information"
            subtitle="How you appear in PaisaPilot"
            action={
              !editMode && (
                <Button variant="secondary" size="sm" onClick={() => setEditMode(true)}>
                  Edit
                </Button>
              )
            }
          />
          <div className="p-5">
            {editMode ? (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveProfile();
                }}
              >
                <Field label="Full name">
                  <Input name="name" value={tempUser.name} onChange={handleInputChange} autoComplete="name" required maxLength={80} />
                </Field>
                <Field label="Email address">
                  <Input type="email" name="email" value={tempUser.email} onChange={handleInputChange} autoComplete="email" required />
                </Field>
                <div className="flex gap-2 pt-1">
                  <Button type="submit" loading={loading}>
                    Save changes
                  </Button>
                  <Button variant="secondary" onClick={handleCancelEdit} disabled={loading}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <dl className="divide-y divide-line rounded-xl border border-line text-sm">
                <div className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-ink-3">Full name</dt>
                  <dd className="font-medium text-ink">{user.name || "—"}</dd>
                </div>
                <div className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-ink-3">Email</dt>
                  <dd className="truncate font-medium text-ink">{user.email || "—"}</dd>
                </div>
              </dl>
            )}
          </div>
        </Card>

        <Card aria-labelledby="sec-title">
          <CardHeader id="sec-title" icon={ShieldCheck} title="Security" subtitle="Keep your account protected" />
          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
              <div className="flex items-center gap-3">
                <KeyRound className="h-4 w-4 text-ink-3" aria-hidden />
                <div>
                  <p className="text-sm font-medium text-ink">Password</p>
                  <p className="text-xs text-ink-3">At least 8 characters</p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setShowPasswordModal(true)}>
                Change
              </Button>
            </div>
            <a href="mailto:ashishrathee2002dbz@gmail.com" className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 hover:bg-surface-2">
              <span className="flex items-center gap-3">
                <LifeBuoy className="h-4 w-4 text-ink-3" aria-hidden />
                <span>
                  <span className="block text-sm font-medium text-ink">Need help?</span>
                  <span className="block text-xs text-ink-3">Email support</span>
                </span>
              </span>
              <Mail className="h-4 w-4 text-ink-3" aria-hidden />
            </a>
          </div>
        </Card>
      </div>

      <Dialog
        open={showPasswordModal}
        onClose={closePasswordModal}
        title="Change password"
        description="Use at least 8 characters."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={closePasswordModal} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" form="pw-form" loading={loading}>
              Update password
            </Button>
          </>
        }
      >
        <form id="pw-form" onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
          {[
            ["current", "Current password", "current-password"],
            ["new", "New password", "new-password"],
            ["confirm", "Confirm new password", "new-password"],
          ].map(([field, label, autoComplete]) => (
            <PasswordInput
              key={field}
              name={field}
              label={label}
              value={passwordData[field]}
              error={passwordErrors[field]}
              showField={showPassword[field]}
              onToggle={() => togglePasswordVisibility(field)}
              onChange={handlePasswordChange}
              disabled={loading}
              autoComplete={autoComplete}
            />
          ))}
        </form>
      </Dialog>
    </>
  );
};

export default Profile;
