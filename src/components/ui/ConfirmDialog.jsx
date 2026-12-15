import { Modal } from './Modal.jsx'
import { TriangleAlert } from 'lucide-react'

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = 'Удалить', danger = true, children }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      icon={TriangleAlert}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <button className="btn btn-soft" onClick={onClose}>Отмена</button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} data-autofocus={danger ? '' : undefined}>
            {confirmLabel}
          </button>
        </div>
      }
    >
      {description ? <p className="text-sm leading-relaxed text-muted">{description}</p> : null}
      {children}
    </Modal>
  )
}
