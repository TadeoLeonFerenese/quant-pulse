import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShieldCheck } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { FormInput } from './FormInput';
import { FormSelect } from './FormSelect';
import { StatusPill } from './StatusPill';

describe('UI Atoms', () => {
  it('renders Button with uniform h-9/h-10 heights, px-3, and semantic success/danger variants', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    const onDanger = vi.fn();

    render(
      <div>
        <Button variant="success" size="sm" onClick={onSuccess}>
          Agregar
        </Button>
        <Button variant="danger" size="md" onClick={onDanger}>
          Quitar
        </Button>
        <Button variant="primary">Acción</Button>
        <Button variant="secondary">Secundario</Button>
        <Button variant="ghost">Sutil</Button>
      </div>,
    );

    const addBtn = screen.getByRole('button', { name: 'Agregar' });
    expect(addBtn).toHaveAttribute('type', 'button');
    expect(addBtn.className).toContain('bg-emerald-600');
    expect(addBtn.className).toContain('h-9');
    expect(addBtn.className).toContain('px-3');

    const removeBtn = screen.getByRole('button', { name: 'Quitar' });
    expect(removeBtn.className).toContain('bg-rose-600');
    expect(removeBtn.className).toContain('h-10');
    expect(removeBtn.className).toContain('px-3');

    await user.click(addBtn);
    await user.click(removeBtn);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onDanger).toHaveBeenCalledTimes(1);
  });

  it('renders StatusPill strictly as non-interactive <span> with zero false affordance and zero emojis', () => {
    render(
      <StatusPill tone="success" icon={ShieldCheck}>
        Oportunidad
      </StatusPill>,
    );

    const pill = screen.getByText('Oportunidad').closest('span[data-tone]');
    expect(pill).not.toBeNull();
    expect(pill?.tagName).toBe('SPAN');
    expect(pill).toHaveAttribute('data-tone', 'success');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(pill?.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });

  it('renders FormInput with h-10 px-3, associated label, tabular-nums, and optional suffix', () => {
    render(
      <FormInput
        id="capital-input"
        label="Capital"
        type="number"
        value="1000"
        suffix="USD"
        onChange={vi.fn()}
      />,
    );

    const input = screen.getByLabelText('Capital');
    expect(input.className).toContain('h-10');
    expect(input.className).toContain('px-3');
    expect(input.className).toContain('tabular-nums');
    expect(screen.getByText('USD')).toBeInTheDocument();
  });

  it('renders FormSelect with h-10 px-3, appearance-none, and centered Lucide ChevronDown', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { container } = render(
      <FormSelect
        id="rate-select"
        label="Tipo de tasa"
        value="TNA"
        onChange={onChange}
        options={[
          { value: 'TNA', label: 'TNA' },
          { value: 'TEA', label: 'TEA' },
        ]}
      />,
    );

    const select = screen.getByLabelText('Tipo de tasa');
    expect(select.className).toContain('h-10');
    expect(select.className).toContain('px-3');
    expect(select.className).toContain('appearance-none');

    const chevron = container.querySelector('svg[aria-hidden="true"]');
    expect(chevron).not.toBeNull();
    expect(chevron?.getAttribute('class')).toContain('-translate-y-1/2');

    await user.selectOptions(select, 'TEA');
    expect(onChange).toHaveBeenCalledWith('TEA');
  });
});
