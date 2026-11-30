import { toast } from 'sonner';
import { useAmsStore } from '../store/useAmsStore';

export function showActionToast(message: string, withUndo = true) {
  toast.success(message, {
    duration: 4500,
    action: withUndo
      ? {
          label: 'Undo',
          onClick: () => {
            useAmsStore.getState().undoLastAction();
            toast.info('Action undone');
          },
        }
      : undefined,
  });
}

export function showErrorToast(message: string) {
  toast.error(message, { duration: 4000 });
}
