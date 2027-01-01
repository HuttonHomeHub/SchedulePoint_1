import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { LinkCard } from './LinkCard';

import { aDependency } from '@/test/fake-plan-server';

const link = aDependency({
  type: 'FS',
  lagMinutes: 960,
  lagDays: 2,
  predecessor: { id: 'a1', code: null, name: 'Dig' },
  successor: { id: 'a2', code: null, name: 'Pour' },
});
const OPEN = { readable: true, writable: true, reason: null };
function show(over: Partial<React.ComponentProps<typeof LinkCard>> = {}) {
  const props = {
    onSave: vi.fn().mockResolvedValue(null),
    onRemove: vi.fn().mockResolvedValue(null),
    onAllDetails: vi.fn(),
    onClose: vi.fn(),
  };
  render(<LinkCard link={link} hoursPerDay={8} gate={OPEN} {...props} {...over} />);
  return props;
}
const lag = () => screen.getByLabelText('Lag');

describe('LinkCard', () => {
  it('says what the link does and opens in its lag', () => {
    show();
    expect(screen.getByText('“Pour” can start 2d after “Dig” finishes.')).toBeInTheDocument();
    expect(lag()).toHaveFocus();
  });
  it('saves a lag on Enter and a type as it is chosen', async () => {
    const { onSave } = show();
    fireEvent.change(lag(), { target: { value: '1d 4h' } });
    fireEvent.keyDown(lag(), { key: 'Enter' });
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(link, { lagMinutes: 720 }));
    await waitFor(() => expect(lag()).not.toHaveAttribute('readonly'));
    fireEvent.click(screen.getByRole('radio', { name: 'SS' }));
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(link, { type: 'SS' }));
  });
  it('sends nothing for an untouched lag or one that cannot be read', () => {
    const { onSave } = show();
    fireEvent.keyDown(lag(), { key: 'Enter' });
    fireEvent.change(lag(), { target: { value: 'soon' } });
    fireEvent.keyDown(lag(), { key: 'Enter' });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
  it('keeps what was typed when the save is refused', async () => {
    show({ onSave: vi.fn().mockResolvedValue('Somebody else changed it.') });
    fireEvent.change(lag(), { target: { value: '5d' } });
    fireEvent.keyDown(lag(), { key: 'Enter' });
    expect(await screen.findByText('Somebody else changed it.')).toBeInTheDocument();
    expect(lag()).toHaveValue('5d');
  });
  it('removes the link and closes', async () => {
    const { onRemove, onClose } = show();
    fireEvent.click(screen.getByRole('button', { name: 'Remove link' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onRemove).toHaveBeenCalledWith(link);
  });
  it('reads, and offers no change, without the edit control', () => {
    show({ gate: { readable: true, writable: false, reason: 'Start editing to change a link.' } });
    expect(lag()).toHaveAttribute('readonly');
    expect(screen.getByText('Start editing to change a link.')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove link' })).not.toBeInTheDocument();
  });
});
