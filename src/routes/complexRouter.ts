// 김명관 / 60220889
import { Router } from 'express';
import * as complex from '../controllers/complexController.js';

const router = Router();

router.get('/', complex.list);   // 회원가입 화면에서 사용하므로 로그인 불필요

export default router;
