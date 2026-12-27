// What to tell someone when sending or checking an emailed code fails.
const MESSAGES = {
  otp_expired: "That code is wrong or has expired. Check it, or send a new one.",
  over_email_send_rate_limit: "Too many codes were sent. Wait a minute, then try again.",
  over_request_rate_limit: "Too many tries. Wait a few minutes, then try again.",
  email_address_invalid: "That email address doesn't look right.",
  email_address_not_authorized: "We can't email that address yet. Please contact support.",
  signup_disabled: "New accounts are closed right now.",
  otp_disabled: "New accounts are closed right now.",
};

export function emailError(error) {
  return MESSAGES[error?.code] || "Something went wrong. Check your connection and try again.";
}
