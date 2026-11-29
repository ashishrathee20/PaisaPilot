// Class names for the Login and Signup screens, on the design-system tokens (see index.css).

const base = {
  pageContainer: "min-h-dvh flex items-center justify-center p-4 bg-canvas",
  cardContainer: "w-full max-w-md bg-surface border border-line rounded-2xl shadow-[var(--shadow-pop)] overflow-hidden",
  header: "bg-navy px-6 py-7 text-center relative",
  avatar: "w-14 h-14 mx-auto rounded-2xl bg-white/10 text-[#34d399] flex items-center justify-center mb-4",
  headerTitle: "text-2xl font-bold tracking-tight text-white",
  headerSubtitle: "text-[#b9c5d8] mt-1.5 text-sm",
  formContainer: "p-6 sm:p-8",
  label: "block text-[13px] font-medium text-ink-2 mb-1.5",
  inputContainer: "relative",
  inputIcon: "absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-ink-3",
  input: "w-full h-11 pl-10 pr-4 bg-surface text-ink border border-line rounded-[10px] placeholder:text-ink-3 hover:border-line-strong focus:outline-none focus:border-brand focus:ring-3 focus:ring-brand/20",
  passwordInput: "w-full h-11 pl-10 pr-10 bg-surface text-ink border border-line rounded-[10px] placeholder:text-ink-3 hover:border-line-strong focus:outline-none focus:border-brand focus:ring-3 focus:ring-brand/20",
  passwordToggle: "absolute inset-y-0 right-0 pr-3 flex items-center text-ink-3 hover:text-ink",
  checkboxContainer: "mb-6 flex items-center",
  checkbox: "w-4 h-4 rounded border-line-strong accent-[var(--color-brand)]",
  checkboxLabel: "ml-2 block text-sm text-ink-2",
  button: "w-full h-11 bg-btn-primary text-btn-primary-ink hover:bg-btn-primary-hover rounded-[10px] font-semibold shadow-sm transition-colors flex items-center justify-center",
  buttonDisabled: "opacity-70 cursor-not-allowed",
  spinner: "animate-spin -ml-1 mr-3 h-5 w-5",
};

export const loginStyles = {
  ...base,
  errorContainer: "mb-6 p-3 bg-negative-soft text-negative rounded-lg flex items-center text-sm",
  errorIcon: "w-6 h-6 rounded-full bg-surface flex items-center justify-center mr-3",
  errorText: "break-words",
  signUpContainer: "mt-6 text-center text-sm",
  signUpText: "text-ink-3",
  signUpLink: "font-semibold text-brand-ink hover:underline",
};

export const signupStyles = {
  ...base,
  backButton: "absolute top-4 left-4 p-2 text-white rounded-full hover:bg-white/10 transition-colors",
  apiError: "mb-4 rounded-lg bg-negative-soft px-3 py-2 text-center text-sm text-negative",
  fieldError: "mt-1.5 text-xs font-medium text-negative",
  // Signup appends border-line / border-negative per field, so no border colour here
  input: base.input.replace("border border-line", "border"),
  passwordInput: base.passwordInput.replace("border border-line", "border"),
  signInContainer: "mt-6 text-center text-sm",
  signInText: "text-ink-3",
  signInLink: "font-semibold text-brand-ink hover:underline",
};
