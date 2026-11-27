import { Router } from 'express';
import { expireGifts } from '../gifts.js';
import { balances, recentTransactions, usageToday } from '../wallet.js';

export default function walletRoutes(db) {
  const r = Router();

  // Read-only: balances, today's usage and the latest transactions. Clients can never write to the wallet directly.
  r.get('/', (req, res) => {
    expireGifts(db); // unanswered gifts come back before the balance is shown
    res.json({ balances: balances(db, req.user), usage: usageToday(db, req.user), transactions: recentTransactions(db, req.user.id) });
  });

  return r;
}
