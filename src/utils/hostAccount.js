export function isVerifiedHostAccount(user) {
  return user?.is_anonymous === false && typeof user.email === 'string' && !!user.email_confirmed_at;
}
