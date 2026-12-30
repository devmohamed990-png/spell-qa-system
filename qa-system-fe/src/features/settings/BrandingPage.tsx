import { useQueryClient } from '@tanstack/react-query';
import { applyBrand } from '@/app/branding';
import { isValidHex } from '@/domain/color';
import { BrandEditor } from './BrandEditor';
import { SaveBar } from './SaveBar';
import { useDraft, useSettings } from './context';

export function BrandingPage() {
  const { company, canManage, saving, save } = useSettings();
  const qc = useQueryClient();
  const initial = { logoDataUrl: company.logoDataUrl, primaryColor: company.primaryColor };
  const [draft, setDraft, dirty] = useDraft(initial);
  const onSave = async () => {
    const saved = await save({ ...company, ...draft });
    if (saved) {
      applyBrand(saved.primaryColor); // QA-29: resolves the fallback itself
      void qc.invalidateQueries({ queryKey: ['platform'] });
    }
  };
  return (
    <div>
      <BrandEditor
        name={company.name}
        shortName={company.shortName}
        department={company.department}
        logoDataUrl={draft.logoDataUrl}
        color={draft.primaryColor}
        form={company.forms.consignment}
        disabled={!canManage}
        onChange={(p) => setDraft((d) => ({ ...d, ...p }))}
      />
      <SaveBar canManage={canManage} dirty={dirty} valid={isValidHex(draft.primaryColor)} saving={saving} onSave={() => void onSave()} onDiscard={() => setDraft(initial)} />
    </div>
  );
}
