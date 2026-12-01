// 김명관 / 60220889
// Passport가 req.user에 저장하는 사용자의 타입

declare global {
  namespace Express {
    interface User {
      id: number;
      email: string;
      name: string;
      role: 'RESIDENT' | 'ADMIN';
      complexId: number;
      complexName: string;
    }
  }
}

export {};
