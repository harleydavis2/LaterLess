import { Trophy } from 'lucide-react';
import { EmptyState } from '../components/States.jsx';

export default function Challenges() {
  return (
    <>
      <h1 className="mb-5 text-2xl font-semibold tracking-tight">Challenges</h1>
      <EmptyState icon={Trophy} title="No challenges yet" text="Optional shared goals with friends will show up here." />
    </>
  );
}
