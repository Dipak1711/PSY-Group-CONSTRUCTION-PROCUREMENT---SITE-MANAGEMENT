import { Trash2 } from 'lucide-react';
import { useApp } from '../../app/session';
import { adminDelete, type Kind } from '../../services/actions/admin';
import { removeFile } from '../../services/storage';
import { Button, useAction, useFeedback } from './ui';

/** Shown to the Owner / Admin only. */
export function DeleteButton({ kind, id, name, fileId, onDone, label }: { kind: Kind; id: string; name: string; fileId?: string; onDone?: () => void; label?: string }) {
  const { user } = useApp();
  const act = useAction();
  const { confirm } = useFeedback();
  if (user.role !== 'owner') return null;
  return (
    <Button small variant="danger" title={`Delete ${name}`} aria-label={`Delete ${name}`} onClick={async (e) => {
      e.stopPropagation();
      if (!(await confirm(`Delete ${name}?`, 'This cannot be undone.', 'Delete'))) return;
      if (!act((d) => adminDelete(d, user, kind, id), `${name} deleted.`)) return;
      if (fileId) removeFile(fileId);
      onDone?.();
    }}><Trash2 size={13} />{label}</Button>
  );
}
