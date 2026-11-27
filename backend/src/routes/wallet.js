import { Router } from 'express';
import { balances, recentTransactions } from '../wallet.js';

export default function walletRoutes(db) {
  const r = Router();

  // Read-only: balances and the latest transactions. Clients can never write to the wallet directly.
  r.get('/', (req, res) => {
    res.json({ balances: balances(db, req.user), transactions: recentTransactions(db, req.user.id) });
  });

  return r;
}
