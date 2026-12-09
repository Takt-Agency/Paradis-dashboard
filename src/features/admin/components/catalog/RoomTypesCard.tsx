import { faBed, faPen, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import type { RoomType, RoomTypeInput } from '@/domain/types'
import { formatAmount } from '@/lib/format'
import { useAdminMutation, useCan, useDialog } from '../../hooks'
import { createRoomType, deleteRoomType, patchRoomType } from '../../services/catalog'
import { AdminConfirm, AdminModal } from '../Dialogs'
import { cleanRoomType, EMPTY_ROOM, RoomTypeFields, roomTypeValid } from './RoomTypeFields'

// Types de chambre d'un établissement : liste, ajout, modification, suppression (module catalogue, niveau « gérer »)
export function RoomTypesCard({ establishmentId, rooms }: { establishmentId: string; rooms: RoomType[] }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const manage = can('catalog', 'manage')
  const editor = useDialog<RoomType | 'new'>()
  const remover = useDialog<RoomType>()
  const remove = useAdminMutation(deleteRoomType, { success: t('establishments.rooms.deleted'), onSuccess: remover.close })

  return (
    <Card>
      <CardHeader
        icon={faBed}
        title={t('establishments.rooms.title')}
        subtitle={t('establishments.rooms.subtitle')}
        action={
          manage && (
            <Button size="sm" variant="outline" icon={faPlus} onClick={() => editor.open('new')}>
              {t('establishments.rooms.add')}
            </Button>
          )
        }
      />
      <CardBody>
        {rooms.length === 0 ? (
          <EmptyState icon={faBed} title={t('establishments.rooms.empty')} className="py-6" />
        ) : (
          <ul className="divide-y divide-navy-50">
            {rooms.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-navy-700">
                    {r.name}
                    {!r.active && <Badge tone="neutral">{t('establishments.rooms.inactive')}</Badge>}
                  </p>
                  <p className="text-xs text-navy-400">
                    {t('common:domain.guests', { count: r.capacity })} · {t('establishments.rooms.unitsCount', { count: r.units })}
                  </p>
                </div>
                <p className="font-semibold text-navy-700">{t('establishments.rooms.perNight', { amount: formatAmount(r.basePrice) })}</p>
                {manage && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" icon={faPen} onClick={() => editor.open(r)}>
                      {t('common:actions.edit')}
                    </Button>
                    <Button size="sm" variant="ghost" icon={faTrash} onClick={() => remover.open(r)}>
                      {t('common:actions.delete')}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>

      {editor.value && <RoomTypeDialog establishmentId={establishmentId} room={editor.value === 'new' ? undefined : editor.value} onClose={editor.close} />}

      <AdminConfirm
        open={remover.isOpen}
        onClose={remover.close}
        onConfirm={() => remover.value && remove.mutate({ id: remover.value.id })}
        title={t('establishments.rooms.deleteTitle', { name: remover.value?.name })}
        confirmLabel={t('common:actions.delete')}
        tone="danger"
        loading={remove.isPending}
      >
        <p className="text-sm text-navy-500">{t('establishments.rooms.deleteBody')}</p>
      </AdminConfirm>
    </Card>
  )
}

function RoomTypeDialog({ establishmentId, room, onClose }: { establishmentId: string; room?: RoomType; onClose: () => void }) {
  const { t } = useTranslation('admin')
  const [value, setValue] = useState<RoomTypeInput>(room ? { name: room.name, capacity: room.capacity, units: room.units, basePrice: room.basePrice, active: room.active } : { ...EMPTY_ROOM })
  const create = useAdminMutation(createRoomType, { success: t('establishments.rooms.added'), onSuccess: onClose })
  const patch = useAdminMutation(patchRoomType, { success: t('establishments.rooms.saved'), onSuccess: onClose })
  const pending = create.isPending || patch.isPending

  const submit = () => {
    if (!roomTypeValid(value)) return
    const input = cleanRoomType(value)
    if (room) patch.mutate({ id: room.id, patch: input })
    else create.mutate({ establishmentId, input })
  }

  return (
    <AdminModal
      open
      onClose={onClose}
      title={room ? t('establishments.rooms.editTitle', { name: room.name }) : t('establishments.rooms.addTitle')}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button onClick={submit} disabled={!roomTypeValid(value)} loading={pending}>
            {t('common:actions.save')}
          </Button>
        </>
      }
    >
      <RoomTypeFields value={value} onChange={setValue} />
    </AdminModal>
  )
}
