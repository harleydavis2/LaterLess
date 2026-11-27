import { Users } from 'lucide-react';
import { EmptyState } from '../components/States.jsx';

export default function Circle() {
  return (
    <>
      <h1 className="mb-5 text-2xl font-semibold tracking-tight">Circle</h1>
      <EmptyState icon={Users} title="Friends are coming soon" text="Add friends, gift earned minutes and see the progress they choose to share." />
    </>
  );
}
