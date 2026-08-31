document.addEventListener("DOMContentLoaded", async () => {
  if (getToken()) {
    const result = await callApi("get_user");

    if (
      result &&
      result.status === "success" &&
      result.user
    ) {
      setSession(getToken(), result.user);
      window.location.replace("home.html");
    } else {
      clearSession();
    }
  }
});


function openAuthModal(tab = "login") {
  switchAuth(tab);
  document.getElementById("auth-modal").classList.add("open");
}

function closeAuthModal() {
  document.getElementById("auth-modal").classList.remove("open");
}

function switchAuth(tab) {
  document.getElementById("tab-login").classList.toggle("active", tab === "login");
  document.getElementById("tab-reg").classList.toggle("active", tab === "reg");
  document.getElementById("form-login").style.display = tab === "login" ? "block" : "none";
  document.getElementById("form-reg").style.display = tab === "reg" ? "block" : "none";
}

function startWithEmail() {
  const email = document.getElementById("quick-email").value;
  if (email) {
    document.getElementById("reg-email").value = email;
    openAuthModal("reg");
  } else {
    openAuthModal("reg");
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const btn = document.getElementById("btn-login");
  btn.disabled = true; btn.innerText = "Signing in...";

  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;

  const res = await callApi("login", { email, password });
  btn.disabled = false; btn.innerText = "Sign In";

  if (res.status === "success") {
    setSession(res.token, res.user);
    showToast("Login successful!", "success");
    setTimeout(() => { window.location.href = "home.html"; }, 800);
  } else {
    showToast(res.message || "Invalid credentials", "error");
  }
}

// OTP bhej diya gaya hai ya nahi - track karne ke liye
let otpSent = false;
let otpSentForEmail = "";

// "Send OTP" button dabane par - register call karta hai jo email pe OTP bhej deta hai
async function handleSendOtp(e) {
  e.preventDefault();

  const name = document.getElementById("reg-name").value;
  const email = document.getElementById("reg-email").value;
  const password = document.getElementById("reg-password").value;
  const phone = document.getElementById("reg-phone").value;

  if (!name || !email || !password || !phone) {
    showToast(
      "Pehle Name, Email, Password aur Phone Number bharein",
      "error"
    );
    return;
  }

  if (password.length < 6) {
    showToast("Password must be at least 6 characters", "error");
    return;
  }

  const btn = document.getElementById("btn-send-otp");
  btn.disabled = true;
  btn.innerText = "Sending...";

  const res = await callApi("register", {
    name,
    email,
    password,
    phone
  });

  btn.disabled = false;

  if (res.status === "success" && res.otpRequired) {
    otpSent = true;
    otpSentForEmail = email;

    document.getElementById("otp-code").disabled = false;
    document.getElementById("reg-email").disabled = true;

    btn.innerText = "Resend OTP";

    showToast(
      res.message || "OTP sent to your email",
      "success"
    );
  } else {
    btn.innerText = "Send OTP";
    showToast(
      res.message || "Failed to send OTP",
      "error"
    );
  }
}

// "Create Account" (form submit) - OTP verify karke account finally create karta hai
async function handleRegisterSubmit(e) {
  e.preventDefault();

  if (!otpSent) {
    showToast("Pehle 'Send OTP' button dabayein", "error");
    return;
  }

  const otp = document.getElementById("otp-code").value;
  if (!otp) {
    showToast("OTP daalein", "error");
    return;
  }

  const btn = document.getElementById("btn-reg");
  btn.disabled = true; btn.innerText = "Verifying...";

  const res = await callApi("verify_otp", { email: otpSentForEmail, otp });

  btn.disabled = false; btn.innerText = "Create Account";

  if (res.status === "success") {
    setSession(res.token, res.user);
    showToast(res.message || "Account created!", "success");
    setTimeout(() => { window.location.href = "home.html"; }, 800);
  } else {
    showToast(res.message || "Invalid OTP", "error");
  }
}


window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.switchAuth = switchAuth;
window.startWithEmail = startWithEmail;
window.handleLogin = handleLogin;
window.handleSendOtp = handleSendOtp;
window.handleRegisterSubmit = handleRegisterSubmit;




