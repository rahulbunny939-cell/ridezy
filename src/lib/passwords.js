// Lightweight password strength gate for sign-up / reset. Blocks the obvious weak
// patterns without requiring a full password policy UI.
const COMMON = ["password", "passw0rd", "123456", "12345678", "11111111", "00000000", "abcd1234", "qwerty", "abc12345"];
const SEQUENTIAL = ["1234", "12345", "123456", "23456", "34567", "45678", "56789", "67890", "abcd", "qwer", "asdf"];

export function passwordStrength(value) {
  const v = String(value || "");
  if (v.length < 8) return "Use at least 8 characters.";
  const lower = v.toLowerCase();
  if (COMMON.includes(lower)) return "That password is too common — choose something unique.";
  for (const seq of SEQUENTIAL) {
    if (lower.includes(seq)) return "Avoid sequential patterns like 1234 or abcd.";
  }
  const hasLetter = /[a-zA-Z]/.test(v);
  const hasNumber = /[0-9]/.test(v);
  if (!hasLetter || !hasNumber) return "Include both a letter and a number.";
  return "";
}

export function isValidPassword(value) {
  return passwordStrength(value) === "";
}