// 김명관 / 60220889
// complexController — 회원가입 화면의 단지 선택 목록

import type { RequestHandler } from 'express';
import * as store from '../stores/complexStore.js';

// GET /complexes — 로그인 없이 조회 가능
export const list: RequestHandler = async (req, res) => {
  res.json(await store.findAll());
};
