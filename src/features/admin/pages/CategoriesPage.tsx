import { faPen, faPlus, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Checkbox, FilterSelect, SelectField, TextArea, TextField } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { formatNumber } from '@/lib/format'
import { matches } from '@/lib/text'
import { AdminConfirm, AdminModal } from '../components/Dialogs'
import { ListToolbar } from '../components/ListToolbar'
import { pick, useDataLang } from '../components/platform/LangSwitch'
import { TextCell } from '../components/Thumb'
import { CATEGORY_TYPES, DEPARTMENTS, type CategoryType } from '../demo/referential'
import { ADMIN_QK, useAdminMutation, useCan, useDialog, useUrlFilters } from '../hooks'
import {
  deleteCategory,
  deletePlace,
  fetchCategories,
  fetchPlaces,
  saveCategory,
  savePlace,
  type CategoryInput,
  type CategoryWithUsage,
  type PlaceInput,
  type PlaceWithUsage,
} from '../services/referential'

type Tab = 'categories' | 'places'

// Catégories (hébergements, événements, biens) et lieux / destinations
export function CategoriesPage() {
  const { t } = useTranslation('admin')
  const { filters, setFilter } = useUrlFilters({ tab: 'categories', q: '', type: '', kind: '' })
  const [, setParams] = useSearchParams()
  const tab = (filters.tab === 'places' ? 'places' : 'categories') as Tab
  const categories = useQuery({ queryKey: [ADMIN_QK, 'categories'], queryFn: fetchCategories })
  const places = useQuery({ queryKey: [ADMIN_QK, 'places'], queryFn: fetchPlaces })

  // Changement d'onglet ou réinitialisation : un seul passage dans l'URL (filtres vidés, onglet conservé)
  const goTo = (next: Tab) => setParams(next === 'places' ? { tab: 'places' } : {}, { replace: true })
  const activeCount = (filters.q ? 1 : 0) + ((tab === 'categories' ? filters.type : filters.kind) ? 1 : 0)

  return (
    <>
      <PageHeader title={t('categories.title')} subtitle={t('categories.subtitle')} />
      <Tabs
        className="mb-6"
        items={[
          { key: 'categories', label: t('categories.tabs.categories'), count: categories.data?.length },
          { key: 'places', label: t('categories.tabs.places'), count: places.data?.length },
        ]}
        value={tab}
        onChange={goTo}
      />
      {tab === 'categories' ? (
        <CategoriesTab rows={categories.data} loading={categories.isPending} q={filters.q} type={filters.type} setFilter={setFilter} activeCount={activeCount} reset={() => goTo('categories')} />
      ) : (
        <PlacesTab rows={places.data} loading={places.isPending} q={filters.q} kind={filters.kind} setFilter={setFilter} activeCount={activeCount} reset={() => goTo('places')} />
      )}
    </>
  )
}

type FilterProps = { setFilter: (key: 'q' | 'type' | 'kind' | 'tab', value: string) => void; activeCount: number; reset: () => void }

/* ---------- Catégories ---------- */

function CategoriesTab({ rows, loading, q, type, setFilter, activeCount, reset }: { rows?: CategoryWithUsage[]; loading: boolean; q: string; type: string } & FilterProps) {
  const { t } = useTranslation('admin')
  const lang = useDataLang()
  const can = useCan()
  const editable = can('referential', 'manage')
  const form = useDialog<CategoryWithUsage | 'new'>()
  const removing = useDialog<CategoryWithUsage>()
  const remove = useAdminMutation((id: string, actor) => deleteCategory(id, actor), { success: t('categories.deleted'), onSuccess: removing.close })

  const filtered = useMemo(
    () => rows?.filter((c) => (!type || c.type === type) && matches(q, c.key, c.label.fr, c.label.en)),
    [rows, q, type],
  )

  const columns: Column<CategoryWithUsage>[] = [
    { key: 'label', header: t('categories.columns.label'), cell: (c) => <TextCell title={pick(c.label, lang)} subtitle={c.key} />, sortValue: (c) => pick(c.label, lang) },
    { key: 'type', header: t('categories.columns.type'), cell: (c) => t(`categories.types.${c.type}`), sortValue: (c) => c.type, hideBelow: 'sm' },
    { key: 'usage', header: t('categories.columns.usage'), cell: (c) => formatNumber(c.usage), sortValue: (c) => c.usage, align: 'right', hideBelow: 'md' },
    {
      key: 'active',
      header: t('common.status'),
      cell: (c) => <Badge tone={c.active ? 'success' : 'neutral'}>{t(c.active ? 'categories.active' : 'categories.inactive')}</Badge>,
      sortValue: (c) => Number(c.active),
    },
  ]
  if (editable)
    columns.push({
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (c) => (
        <div className="flex justify-end gap-1">
          <IconButton icon={faPen} label={t('common:actions.edit')} onClick={() => form.open(c)} />
          <IconButton
            icon={faTrashCan}
            label={c.usage > 0 ? t('categories.cannotDelete', { count: c.usage }) : t('common:actions.delete')}
            disabled={c.usage > 0}
            onClick={() => removing.open(c)}
            className="hover:bg-red-50 hover:text-red-600"
          />
        </div>
      ),
    })

  return (
    <Card>
      <ListToolbar
        activeCount={activeCount}
        onReset={reset}
        actions={
          editable && (
            <Button size="sm" icon={faPlus} onClick={() => form.open('new')}>
              {t('categories.new')}
            </Button>
          )
        }
      >
        <SearchInput value={q} onChange={(v) => setFilter('q', v)} placeholder={t('categories.search')} />
        <FilterSelect
          label={t('categories.columns.type')}
          value={type}
          onChange={(e) => setFilter('type', e.target.value)}
          options={[{ value: '', label: t('categories.allTypes') }, ...CATEGORY_TYPES.map((k) => ({ value: k, label: t(`categories.types.${k}`) }))]}
        />
      </ListToolbar>
      <DataTable rows={filtered} columns={columns} rowKey={(c) => c.id} loading={loading} pageSize={20} />

      <AdminModal open={form.isOpen} onClose={form.close} title={form.value === 'new' ? t('categories.new') : t('categories.editTitle')}>
        {form.value && <CategoryForm key={form.value === 'new' ? 'new' : form.value.id} initial={form.value === 'new' ? undefined : form.value} onDone={form.close} />}
      </AdminModal>

      <AdminConfirm
        open={removing.isOpen}
        onClose={removing.close}
        onConfirm={() => removing.value && remove.mutate(removing.value.id)}
        title={t('categories.deleteTitle')}
        tone="danger"
        confirmLabel={t('common:actions.delete')}
        loading={remove.isPending}
      >
        <p className="text-sm text-navy-500">{t('categories.deleteBody', { name: removing.value ? pick(removing.value.label, lang) : '' })}</p>
      </AdminConfirm>
    </Card>
  )
}

function CategoryForm({ initial, onDone }: { initial?: CategoryWithUsage; onDone: () => void }) {
  const { t } = useTranslation('admin')
  const [value, setValue] = useState<CategoryInput>(
    initial ? { id: initial.id, type: initial.type, key: initial.key, label: { ...initial.label }, icon: initial.icon, active: initial.active } : { type: 'establishment', key: '', label: { fr: '', en: '' }, icon: '', active: true },
  )
  const save = useAdminMutation(saveCategory, { success: t('categories.saved'), onSuccess: onDone })
  const keyValid = /^[a-z][a-zA-Z0-9-]*$/.test(value.key)
  const valid = keyValid && value.label.fr.trim() && value.label.en.trim()
  // Une catégorie déjà utilisée garde son type et sa clé (référencés par les offres)
  const locked = Boolean(initial && initial.usage > 0)

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ ...value, icon: value.icon?.trim() || undefined })
      }}
    >
      <SelectField
        label={t('categories.columns.type')}
        required
        disabled={locked}
        value={value.type}
        onChange={(e) => setValue({ ...value, type: e.target.value as CategoryType })}
        options={CATEGORY_TYPES.map((k) => ({ value: k, label: t(`categories.types.${k}`) }))}
      />
      <TextField
        label={t('categories.fields.key')}
        hint={locked ? t('categories.fields.keyLocked') : t('categories.fields.keyHint')}
        required
        disabled={locked}
        value={value.key}
        error={value.key && !keyValid ? t('categories.fields.keyInvalid') : undefined}
        onChange={(e) => setValue({ ...value, key: e.target.value.trim() })}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label={t('categories.fields.labelFr')} required value={value.label.fr} onChange={(e) => setValue({ ...value, label: { ...value.label, fr: e.target.value } })} />
        <TextField label={t('categories.fields.labelEn')} required value={value.label.en} onChange={(e) => setValue({ ...value, label: { ...value.label, en: e.target.value } })} />
      </div>
      <TextField label={t('categories.fields.icon')} hint={t('categories.fields.iconHint')} value={value.icon ?? ''} onChange={(e) => setValue({ ...value, icon: e.target.value })} />
      <Checkbox label={t('categories.fields.active')} description={t('categories.fields.activeHint')} checked={value.active} onChange={(e) => setValue({ ...value, active: e.target.checked })} />
      <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onDone}>
          {t('common:actions.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!valid}>
          {t('common:actions.save')}
        </Button>
      </div>
    </form>
  )
}

/* ---------- Lieux ---------- */

function PlacesTab({ rows, loading, q, kind, setFilter, activeCount, reset }: { rows?: PlaceWithUsage[]; loading: boolean; q: string; kind: string } & FilterProps) {
  const { t } = useTranslation('admin')
  const lang = useDataLang()
  const can = useCan()
  const editable = can('referential', 'manage')
  const form = useDialog<PlaceWithUsage | 'new'>()
  const removing = useDialog<PlaceWithUsage>()
  const remove = useAdminMutation((id: string, actor) => deletePlace(id, actor), { success: t('categories.places.deleted'), onSuccess: removing.close })

  const filtered = useMemo(() => rows?.filter((p) => (!kind || p.kind === kind) && matches(q, p.name, p.department)), [rows, q, kind])

  const columns: Column<PlaceWithUsage>[] = [
    { key: 'name', header: t('common.name'), cell: (p) => <TextCell title={p.name} subtitle={pick(p.description, lang)} />, sortValue: (p) => p.name, className: 'max-w-md' },
    { key: 'department', header: t('categories.places.department'), cell: (p) => p.department, sortValue: (p) => p.department, hideBelow: 'sm' },
    { key: 'kind', header: t('categories.places.kind'), cell: (p) => t(`categories.places.kinds.${p.kind}`), sortValue: (p) => p.kind, hideBelow: 'md' },
    { key: 'usage', header: t('categories.columns.usage'), cell: (p) => formatNumber(p.usage), sortValue: (p) => p.usage, align: 'right', hideBelow: 'md' },
    { key: 'featured', header: t('categories.places.featured'), cell: (p) => (p.featured ? <Badge tone="brand">{t('categories.places.featured')}</Badge> : t('common.none')), sortValue: (p) => Number(p.featured) },
  ]
  if (editable)
    columns.push({
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (p) => (
        <div className="flex justify-end gap-1">
          <IconButton icon={faPen} label={t('common:actions.edit')} onClick={() => form.open(p)} />
          <IconButton
            icon={faTrashCan}
            label={p.usage > 0 ? t('categories.cannotDelete', { count: p.usage }) : t('common:actions.delete')}
            disabled={p.usage > 0}
            onClick={() => removing.open(p)}
            className="hover:bg-red-50 hover:text-red-600"
          />
        </div>
      ),
    })

  return (
    <Card>
      <ListToolbar
        activeCount={activeCount}
        onReset={reset}
        actions={
          editable && (
            <Button size="sm" icon={faPlus} onClick={() => form.open('new')}>
              {t('categories.places.new')}
            </Button>
          )
        }
      >
        <SearchInput value={q} onChange={(v) => setFilter('q', v)} placeholder={t('categories.places.search')} />
        <FilterSelect
          label={t('categories.places.kind')}
          value={kind}
          onChange={(e) => setFilter('kind', e.target.value)}
          options={[
            { value: '', label: t('categories.places.allKinds') },
            { value: 'city', label: t('categories.places.kinds.city') },
            { value: 'site', label: t('categories.places.kinds.site') },
          ]}
        />
      </ListToolbar>
      <DataTable rows={filtered} columns={columns} rowKey={(p) => p.id} loading={loading} pageSize={20} />

      <AdminModal open={form.isOpen} onClose={form.close} title={form.value === 'new' ? t('categories.places.new') : t('categories.places.editTitle')}>
        {form.value && <PlaceForm key={form.value === 'new' ? 'new' : form.value.id} initial={form.value === 'new' ? undefined : form.value} onDone={form.close} />}
      </AdminModal>

      <AdminConfirm
        open={removing.isOpen}
        onClose={removing.close}
        onConfirm={() => removing.value && remove.mutate(removing.value.id)}
        title={t('categories.places.deleteTitle')}
        tone="danger"
        confirmLabel={t('common:actions.delete')}
        loading={remove.isPending}
      >
        <p className="text-sm text-navy-500">{t('categories.deleteBody', { name: removing.value?.name ?? '' })}</p>
      </AdminConfirm>
    </Card>
  )
}

function PlaceForm({ initial, onDone }: { initial?: PlaceWithUsage; onDone: () => void }) {
  const { t } = useTranslation('admin')
  const [value, setValue] = useState<PlaceInput>(
    initial
      ? { id: initial.id, name: initial.name, department: initial.department, kind: initial.kind, featured: initial.featured, description: { ...initial.description } }
      : { name: '', department: 'Littoral', kind: 'city', featured: false, description: { fr: '', en: '' } },
  )
  const save = useAdminMutation(savePlace, { success: t('categories.places.saved'), onSuccess: onDone })
  const valid = value.name.trim().length > 1

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ ...value, name: value.name.trim() })
      }}
    >
      <TextField label={t('common.name')} required value={value.name} onChange={(e) => setValue({ ...value, name: e.target.value })} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectField
          label={t('categories.places.department')}
          required
          value={value.department}
          onChange={(e) => setValue({ ...value, department: e.target.value })}
          options={DEPARTMENTS.map((d) => ({ value: d, label: d }))}
        />
        <SelectField
          label={t('categories.places.kind')}
          required
          value={value.kind}
          onChange={(e) => setValue({ ...value, kind: e.target.value as PlaceInput['kind'] })}
          options={[
            { value: 'city', label: t('categories.places.kinds.city') },
            { value: 'site', label: t('categories.places.kinds.site') },
          ]}
        />
      </div>
      <TextArea label={t('categories.places.descriptionFr')} rows={3} value={value.description.fr} onChange={(e) => setValue({ ...value, description: { ...value.description, fr: e.target.value } })} />
      <TextArea label={t('categories.places.descriptionEn')} rows={3} value={value.description.en} onChange={(e) => setValue({ ...value, description: { ...value.description, en: e.target.value } })} />
      <Checkbox label={t('categories.places.featured')} description={t('categories.places.featuredHint')} checked={value.featured} onChange={(e) => setValue({ ...value, featured: e.target.checked })} />
      <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onDone}>
          {t('common:actions.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!valid}>
          {t('common:actions.save')}
        </Button>
      </div>
    </form>
  )
}
