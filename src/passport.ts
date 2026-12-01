// 김명관 / 60220889
// Passport 설정 — LocalStrategy(로그인 검증), serializeUser · deserializeUser(로그인 유지)

import bcrypt from 'bcrypt';
import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import * as userStore from './stores/userStore.js';

// ① LocalStrategy — 로그인 요청에서 이메일과 비밀번호 확인
passport.use(new LocalStrategy(
  { usernameField: 'email' },   // 기본값 username 대신 email을 아이디로 사용
  async (email, password, done) => {
    try {
      const user = await userStore.findByEmail(email.trim());
      // 없는 이메일과 틀린 비밀번호는 같은 실패로 처리 (가입된 이메일을 알아낼 수 없게 함)
      if (!user) return done(null, false);
      const matched = await bcrypt.compare(password, user.passwordHash);
      if (!matched) return done(null, false);
      // 전달한 객체가 req.user가 되므로 passwordHash는 제외
      done(null, userStore.toSessionUser(user));
    } catch (err) {
      done(err);
    }
  },
));

// ② 로그인에 성공하면 1회 — 세션에는 사용자 id만 저장
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// ③ 이후 요청마다 — 세션의 id로 사용자를 조회해 req.user에 저장
passport.deserializeUser(async (id: number, done) => {
  try {
    const user = await userStore.findById(id);
    done(null, user ? userStore.toSessionUser(user) : false);   // 없으면 로그아웃 상태
  } catch (err) {
    done(err);
  }
});

export default passport;
