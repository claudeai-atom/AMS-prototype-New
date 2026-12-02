import {
  Archive,
  CheckCircle2,
  Clock,
  CopyPlus,
  Edit3,
  Eye,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  canRoleApproveOrRetireTemplate,
  canRoleEditTemplates,
} from '../../lib/nutritionRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { formatDateCompact } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  ALLERGEN_OPTIONS,
  NUTRITION_DAY_TYPES,
  NUTRITION_TEMPLATE_PREFERENCES,
  type AllergenOption,
  type NutritionDayType,
  type NutritionMealItem,
  type NutritionMealSlot,
  type NutritionTemplate,
  type NutritionTemplatePreference,
  type NutritionTemplatePreferenceVariant,
} from '../../types/ams';
import {
  ConfirmDialog,
  DataTable,
  DetailSheet,
  LibraryEmptyState,
  PageHeader,
  StatusChip,
  type DataTableColumn,
} from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';

export function NutritionTemplatesPage({ embedded = false }: { embedded?: boolean }) {
  const {
    activeRole,
    nutritionTemplates,
    saveNutritionTemplate,
    createNewVersionFromApprovedTemplate,
    approveNutritionTemplate,
    retireNutritionTemplate,
  } = useAmsStore();

  const canEdit = canRoleEditTemplates(activeRole);
  const canApproveOrRetire = canRoleApproveOrRetireTemplate(activeRole);

  const [showRetired, setShowRetired] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [viewTemplate, setViewTemplate] = useState<NutritionTemplate | null>(null);
  const [retireTarget, setRetireTarget] = useState<NutritionTemplate | null>(null);

  // Builder state
  const [editingTemplateId, setEditingTemplateId] = useState<string | undefined>(undefined);
  const [editingFromApproved, setEditingFromApproved] = useState(false);
  const [builderTab, setBuilderTab] = useState<'base' | 'prefs' | 'notes'>('base');
  const [name, setName] = useState('');
  const [dayType, setDayType] = useState<NutritionDayType>('Hard');
  const [preference, setPreference] = useState<NutritionTemplatePreference>('Veg');
  const [slots, setSlots] = useState<NutritionMealSlot[]>([]);
  const [preferenceVariants, setPreferenceVariants] = useState<
    NutritionTemplatePreferenceVariant[]
  >([]);
  const [notes, setNotes] = useState('');

  const visibleTemplates = useMemo(() => {
    return nutritionTemplates
      .filter((t) => (showRetired ? true : t.status !== 'Retired'))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [nutritionTemplates, showRetired]);

  if (!canApproveOrRetire) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <Lock className="h-5 w-5 text-slate-500 mb-2" />
          <h3 className="text-sm font-semibold">Not available</h3>
          <p className="mt-1 text-xs text-slate-500">
            Only Nutritionist and Admin can view nutrition templates.
          </p>
        </CardContent>
      </Card>
    );
  }

  const openCreateBuilder = () => {
    setEditingTemplateId(undefined);
    setEditingFromApproved(false);
    setBuilderTab('base');
    setName('');
    setDayType('Hard');
    setPreference('Veg');
    setSlots([
      {
        id: `slot-${Date.now()}`,
        slotName: 'Breakfast',
        timeOffset: '08:00',
        items: [],
      },
    ]);
    setPreferenceVariants(
      NUTRITION_TEMPLATE_PREFERENCES.map((p) => ({
        preference: p,
        summary: '',
        slots: [],
      }))
    );
    setNotes('');
    setBuilderOpen(true);
  };

  const openEditBuilder = (tpl: NutritionTemplate) => {
    setEditingTemplateId(tpl.id);
    setEditingFromApproved(tpl.status === 'Approved');
    setBuilderTab('base');
    setName(tpl.name);
    setDayType(tpl.dayType);
    setPreference(tpl.preference);
    setSlots(
      tpl.slots.map((s) => ({
        ...s,
        items: s.items.map((i) => ({ ...i, allergenTags: [...i.allergenTags] })),
      }))
    );
    setPreferenceVariants(
      NUTRITION_TEMPLATE_PREFERENCES.map((p) => {
        const existing = tpl.preferenceVariants.find((pv) => pv.preference === p);
        return existing ?? { preference: p, summary: '', slots: [] };
      })
    );
    setNotes(tpl.notes);
    setBuilderOpen(true);
  };

  const addSlot = () => {
    setSlots((prev) => [
      ...prev,
      {
        id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        slotName: 'Meal slot',
        timeOffset: '',
        items: [],
      },
    ]);
  };

  const addItemToSlot = (slotId: string) => {
    const newItem: NutritionMealItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      foodGroup: '',
      householdPortion: '',
      allergenTags: [],
      preferenceTag: preference,
    };
    setSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, items: [...s.items, newItem] } : s))
    );
  };

  const updateItem = (
    slotId: string,
    itemId: string,
    patch: Partial<NutritionMealItem>
  ) => {
    setSlots((prev) =>
      prev.map((s) =>
        s.id === slotId
          ? {
              ...s,
              items: s.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
            }
          : s
      )
    );
  };

  const toggleAllergenTag = (slotId: string, itemId: string, tag: AllergenOption) => {
    setSlots((prev) =>
      prev.map((s) =>
        s.id === slotId
          ? {
              ...s,
              items: s.items.map((it) => {
                if (it.id !== itemId) return it;
                const has = it.allergenTags.includes(tag);
                return {
                  ...it,
                  allergenTags: has
                    ? it.allergenTags.filter((x) => x !== tag)
                    : [...it.allergenTags, tag],
                };
              }),
            }
          : s
      )
    );
  };

  const handleSaveTemplate = () => {
    const res = saveNutritionTemplate({
      id: editingTemplateId,
      name,
      dayType,
      preference,
      slots,
      preferenceVariants: preferenceVariants.filter((pv) => pv.summary.trim().length > 0),
      notes,
    });
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not save template.');
      return;
    }
    showActionToast(
      editingFromApproved
        ? 'Created new Draft version from approved template.'
        : 'Template saved.'
    );
    setBuilderOpen(false);
  };

  const columns: DataTableColumn<NutritionTemplate>[] = [
    {
      key: 'name',
      header: 'Template',
      render: (t) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-slate-100">{t.name}</div>
          <div className="text-[11px] text-slate-500">
            {t.slots.length} meal slot{t.slots.length === 1 ? '' : 's'}
          </div>
        </div>
      ),
    },
    {
      key: 'dayType',
      header: 'Day type',
      render: (t) => <span>{t.dayType}</span>,
    },
    {
      key: 'preference',
      header: 'Preference',
      render: (t) => <span>{t.preference}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (t) => (
        <StatusChip
          label={t.status}
          tone={t.status === 'Approved' ? 'indigo' : 'neutral'}
          icon={
            t.status === 'Approved' ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : t.status === 'Retired' ? (
              <Archive className="h-3 w-3" />
            ) : (
              <Clock className="h-3 w-3" />
            )
          }
        />
      ),
    },
    {
      key: 'version',
      header: 'Version',
      numeric: true,
      render: (t) => <span className="font-mono tabular-nums">v{t.version}</span>,
    },
    {
      key: 'author',
      header: 'Author',
      render: (t) => <span>{t.authorName}</span>,
    },
    {
      key: 'approved',
      header: 'Approved by',
      render: (t) =>
        t.approvedByName ? (
          <div className="text-[11px] text-slate-600 dark:text-slate-300">
            <div>{t.approvedByName}</div>
            <div className="font-mono text-slate-400">
              {t.approvedAt ? formatDateCompact(t.approvedAt.slice(0, 10)) : ''}
            </div>
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (t) => (
        <div
          className="flex flex-wrap items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-[11px]"
            onClick={() => setViewTemplate(t)}
          >
            <Eye className="h-3 w-3" />
            <span>View</span>
          </Button>
          {canEdit && t.status === 'Draft' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => openEditBuilder(t)}
            >
              <Edit3 className="h-3 w-3" />
              <span>Edit</span>
            </Button>
          )}
          {canEdit && t.status === 'Approved' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => {
                const res = createNewVersionFromApprovedTemplate(t.id);
                if (!res.ok) {
                  showErrorToast(res.error ?? 'Could not create new version.');
                  return;
                }
                showActionToast('Created new Draft version.');
              }}
            >
              <CopyPlus className="h-3 w-3" />
              <span>New version</span>
            </Button>
          )}
          {canApproveOrRetire && t.status === 'Draft' && (
            <Button
              type="button"
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => {
                const res = approveNutritionTemplate(t.id);
                if (!res.ok) showErrorToast(res.error ?? 'Could not approve template.');
                else showActionToast('Template approved.');
              }}
            >
              Approve
            </Button>
          )}
          {canApproveOrRetire && t.status !== 'Retired' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => setRetireTarget(t)}
            >
              Retire
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 text-xs">
      {!embedded && (
        <PageHeader
          title="Templates"
          subtitle="Demo data · Food groups and household portions only — no nutrient values or calories. Retired templates stay hidden from plan selection."
          actions={
            canEdit ? (
              <Button type="button" size="sm" onClick={openCreateBuilder}>
                <Plus className="h-3.5 w-3.5" />
                <span>Create template</span>
              </Button>
            ) : undefined
          }
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <StatusChip label="Demo data" tone="neutral" />
          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showRetired}
              onChange={(e) => setShowRetired(e.target.checked)}
            />
            <span>Show retired templates</span>
          </label>
        </div>
        {embedded && canEdit && (
          <Button type="button" size="sm" onClick={openCreateBuilder}>
            <Plus className="h-3.5 w-3.5" />
            <span>Create template</span>
          </Button>
        )}
      </div>

      <DataTable
        rows={visibleTemplates}
        columns={columns}
        rowKey={(t) => t.id}
        onRowClick={(t) => setViewTemplate(t)}
        renderPhoneCard={(t) => ({
          title: t.name,
          subtitle: `${t.dayType} · ${t.preference} · v${t.version}`,
          badge: <StatusChip label={t.status} tone={t.status === 'Approved' ? 'indigo' : 'neutral'} />,
          facts: [
            { label: 'Author', value: t.authorName },
            { label: 'Approved by', value: t.approvedByName ?? '—' },
          ],
        })}
        emptySlot={
          <LibraryEmptyState
            variant="nothing-yet"
            title="No templates shown"
            description="Approved templates can be selected when creating an athlete nutrition plan."
          />
        }
      />

      {/* Read-only Template Detail Sheet */}
      <DetailSheet
        open={Boolean(viewTemplate)}
        onClose={() => setViewTemplate(null)}
        title={viewTemplate ? `${viewTemplate.name} (v${viewTemplate.version})` : 'Template'}
        subtitle={
          viewTemplate
            ? `${viewTemplate.dayType} · ${viewTemplate.preference} · ${viewTemplate.status}`
            : undefined
        }
        footer={
          viewTemplate && (
            <>
              {canEdit && viewTemplate.status === 'Approved' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    openEditBuilder(viewTemplate);
                    setViewTemplate(null);
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit as new Draft version</span>
                </Button>
              )}
              {canApproveOrRetire && viewTemplate.status === 'Draft' && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const res = approveNutritionTemplate(viewTemplate.id);
                    if (res.ok) {
                      showActionToast('Template approved.');
                      setViewTemplate(null);
                    }
                  }}
                >
                  Approve template
                </Button>
              )}
            </>
          )
        }
      >
        {viewTemplate && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 p-3 space-y-1 dark:border-slate-800">
              <div>Author: {viewTemplate.authorName}</div>
              <div>
                Approved by: {viewTemplate.approvedByName ?? 'Not yet approved'}
                {viewTemplate.approvedAt
                  ? ` (${viewTemplate.approvedAt.replace('T', ' ')})`
                  : ''}
              </div>
              {viewTemplate.retiredByName && (
                <div>
                  Retired by: {viewTemplate.retiredByName} (
                  {viewTemplate.retiredAt?.replace('T', ' ')})
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-slate-900 dark:text-slate-100">Base day</div>
              {viewTemplate.slots.map((slot) => (
                <div
                  key={slot.id}
                  className="rounded-lg border border-slate-200 p-3 space-y-1.5 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{slot.slotName}</span>
                    <span className="text-[11px] text-slate-500">{slot.timeOffset}</span>
                  </div>
                  {slot.items.map((it) => (
                    <div
                      key={it.id}
                      className="rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="font-medium">{it.foodGroup}</div>
                      <div className="text-[11px] text-slate-500">
                        Portion: {it.householdPortion} · Preference: {it.preferenceTag}
                        {it.allergenTags.length > 0
                          ? ` · Allergens: ${it.allergenTags.join(', ')}`
                          : ''}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {viewTemplate.preferenceVariants.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Preference versions
                </div>
                {viewTemplate.preferenceVariants.map((pv) => (
                  <div
                    key={pv.preference}
                    className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
                  >
                    <div className="font-medium">{pv.preference}</div>
                    <div className="text-slate-600 dark:text-slate-300">{pv.summary}</div>
                  </div>
                ))}
              </div>
            )}

            {viewTemplate.notes && (
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="font-semibold mb-1">Notes</div>
                <p className="text-slate-600 dark:text-slate-300">{viewTemplate.notes}</p>
              </div>
            )}
          </div>
        )}
      </DetailSheet>

      {/* Template Builder Sheet (Nutritionist only) */}
      <DetailSheet
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title={
          editingFromApproved
            ? 'New template version (Draft)'
            : editingTemplateId
            ? 'Edit template'
            : 'Create template'
        }
        subtitle="Food groups, household portions, and allergen tags only. Zero nutrient values or calories."
        footer={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setBuilderOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={handleSaveTemplate}>
              {editingFromApproved ? 'Save as new Draft version' : 'Save Draft template'}
            </Button>
          </>
        }
      >
        <Tabs
          value={builderTab}
          onValueChange={(v) => setBuilderTab(v as 'base' | 'prefs' | 'notes')}
        >
          <TabsList>
            <TabsTrigger value="base">Base day</TabsTrigger>
            <TabsTrigger value="prefs">Preference version</TabsTrigger>
            <TabsTrigger value="notes">Notes</TabsTrigger>
          </TabsList>

          <TabsContent value="base" className="mt-3 space-y-3">
            <div className="space-y-1">
              <label className="font-medium block">Template name *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Moderate day egg"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="font-medium block">Day type</label>
                <select
                  value={dayType}
                  onChange={(e) => setDayType(e.target.value as NutritionDayType)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {NUTRITION_DAY_TYPES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium block">Preference</label>
                <select
                  value={preference}
                  onChange={(e) =>
                    setPreference(e.target.value as NutritionTemplatePreference)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {NUTRITION_TEMPLATE_PREFERENCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="font-semibold">Meal slots &amp; food groups</span>
              <Button type="button" size="sm" variant="outline" onClick={addSlot}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add meal slot</span>
              </Button>
            </div>

            <div className="space-y-3">
              {slots.map((slot) => (
                <div
                  key={slot.id}
                  className="rounded-lg border border-slate-200 p-3 space-y-2.5 dark:border-slate-800"
                >
                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                    <input
                      value={slot.slotName}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s) =>
                            s.id === slot.id ? { ...s, slotName: e.target.value } : s
                          )
                        )
                      }
                      placeholder="Slot name"
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={slot.timeOffset}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s) =>
                            s.id === slot.id ? { ...s, timeOffset: e.target.value } : s
                          )
                        )
                      }
                      placeholder="Time offset (e.g., 45 min before)"
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSlots((prev) => prev.filter((s) => s.id !== slot.id))
                      }
                      aria-label="Remove slot"
                      className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {slot.items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded border border-slate-200 bg-slate-50/60 p-2.5 space-y-2 dark:border-slate-700 dark:bg-slate-800/40"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <input
                          value={item.foodGroup}
                          onChange={(e) =>
                            updateItem(slot.id, item.id, { foodGroup: e.target.value })
                          }
                          placeholder="Food group"
                          className="rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          value={item.householdPortion}
                          onChange={(e) =>
                            updateItem(slot.id, item.id, {
                              householdPortion: e.target.value,
                            })
                          }
                          placeholder="Household portion (text)"
                          className="rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                        />
                        <select
                          value={item.preferenceTag}
                          onChange={(e) =>
                            updateItem(slot.id, item.id, {
                              preferenceTag: e.target.value as NutritionTemplatePreference,
                            })
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                        >
                          {NUTRITION_TEMPLATE_PREFERENCES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">Allergens:</span>
                        {ALLERGEN_OPTIONS.map((alg) => (
                          <label
                            key={alg}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] cursor-pointer dark:border-slate-700 dark:bg-slate-900"
                          >
                            <input
                              type="checkbox"
                              checked={item.allergenTags.includes(alg)}
                              onChange={() => toggleAllergenTag(slot.id, item.id, alg)}
                            />
                            <span>{alg}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => addItemToSlot(slot.id)}
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add food item</span>
                  </Button>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="prefs" className="mt-3 space-y-3">
            {preferenceVariants.map((pv) => (
              <div key={pv.preference} className="space-y-1">
                <label className="font-medium block">{pv.preference} adaptation</label>
                <textarea
                  rows={2}
                  value={pv.summary}
                  onChange={(e) =>
                    setPreferenceVariants((prev) =>
                      prev.map((x) =>
                        x.preference === pv.preference
                          ? { ...x, summary: e.target.value }
                          : x
                      )
                    )
                  }
                  placeholder={`How this template adapts for ${pv.preference}...`}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            ))}
          </TabsContent>

          <TabsContent value="notes" className="mt-3 space-y-2">
            <label className="font-medium block">Template notes</label>
            <textarea
              rows={5}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Practical guidance for when to choose this template..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            />
          </TabsContent>
        </Tabs>
      </DetailSheet>

      <ConfirmDialog
        open={Boolean(retireTarget)}
        onOpenChange={(o) => {
          if (!o) setRetireTarget(null);
        }}
        title={`Retire "${retireTarget?.name ?? 'template'}"?`}
        description="Retired templates are hidden from new plan selection. Existing published plans remain unchanged."
        confirmLabel="Retire template"
        onConfirm={() => {
          if (!retireTarget) return;
          const res = retireNutritionTemplate(retireTarget.id);
          if (res.ok) showActionToast('Template retired.');
          else showErrorToast(res.error ?? 'Could not retire template.');
          setRetireTarget(null);
        }}
      />
    </div>
  );
}
