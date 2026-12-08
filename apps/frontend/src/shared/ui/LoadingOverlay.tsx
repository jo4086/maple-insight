import { Spinner } from './Spinner';

export const LoadingOverlay = ({ label }: { label: string }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px]" role="status">
      <div className="flex items-center gap-3 rounded-full border border-white/10 bg-app-surface/90 px-5 py-3 shadow-lg">
        <Spinner />
        <span className="text-body font-medium">{label}</span>
      </div>
    </div>
  );
};
