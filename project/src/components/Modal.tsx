import { useState } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}

export default function Modal({ title, onClose, children, wide }: ModalProps) {
  const [closing, setClosing] = useState(false);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="absolute inset-0 bg-ink/50 backdrop-blur-[2px] transition-opacity"
        onClick={() => {
          setClosing(true);
          setTimeout(onClose, 120);
        }}
      />
      <div
        className={`relative bg-white w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} rounded-t-2xl sm:rounded-2xl shadow-lift max-h-[92vh] flex flex-col transition-all duration-150 ${closing ? 'opacity-0 translate-y-2' : 'opacity-100'}`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-ink/10 sticky top-0 bg-white rounded-t-2xl">
          <h3 className="font-display font-bold text-lg text-ink">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-ink/5 text-ink-soft" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
