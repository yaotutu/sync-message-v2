/**
 * 退出登录
 */
export function logout() {
  localStorage.removeItem('user_auth');
}
