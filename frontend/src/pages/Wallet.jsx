import { Wallet as WalletIcon } from 'lucide-react';
import { EmptyState } from '../components/States.jsx';

export default function Wallet() {
  return (
    <>
      <h1 className="mb-5 text-2xl font-semibold tracking-tight">Wallet</h1>
      <EmptyState icon={WalletIcon} title="Your wallet is empty" text="Complete a task to earn scrolling minutes." />
    </>
  );
}
