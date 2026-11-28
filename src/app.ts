// 김명관 / 60220889
// 애플리케이션 진입점 — 공통 미들웨어, 화면 파일, Router, 404, 에러 처리

import path from 'node:path';
import express from 'express';
import session from 'express-session';
import { config } from './config.js';
import authRouter from './routes/authRouter.js';
import complexRouter from './routes/complexRouter.js';
import vehicleRouter from './routes/vehicleRouter.js';
import visitorRouter from './routes/visitorRouter.js';
import zoneRouter from './routes/zoneRouter.js';
import doubleParkingRouter from './routes/doubleParkingRouter.js';
import targetRouter from './routes/targetRouter.js';
import moveRequestRouter from './routes/moveRequestRouter.js';
import notificationRouter from './routes/notificationRouter.js';
import parkingRouter from './routes/parkingRouter.js';
import { notFound, errorHandler } from './middlewares/errorHandlers.js';

const app = express();

app.use(express.json());
// 로그인 상태는 서버 세션에 저장하고, 브라우저에는 세션 id 쿠키만 전달
app.use(session({
  secret: config.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,                  // 화면 JavaScript에서 쿠키를 읽지 못하게 함
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 2,      // 2시간
  },
}));

// 화면 파일 (public 폴더의 HTML, CSS, JavaScript)
app.use(express.static(path.join(import.meta.dirname, '..', 'public')));

app.use('/auth', authRouter);
app.use('/complexes', complexRouter);
app.use('/vehicles', vehicleRouter);
app.use('/visitors', visitorRouter);
app.use('/zones', zoneRouter);
app.use('/double-parkings', doubleParkingRouter);
app.use('/targets', targetRouter);
app.use('/move-requests', moveRequestRouter);
app.use('/notifications', notificationRouter);
app.use('/parking', parkingRouter);
app.use(notFound);
app.use(errorHandler);

app.listen(config.PORT, () => {
  console.log(`http://localhost:${config.PORT}에서 대기 중`);
});
