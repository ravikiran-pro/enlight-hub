import React, { createContext, useCallback, useContext, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { space } from '../theme';
import { Body, Button, Title, useColors } from './ui';

interface Question {
  title: string;
  message: string;
  yes: string;
  no: string;
  danger?: boolean;
}

const Ctx = createContext<(q: Question) => Promise<boolean>>(async () => false);

/** Ask before something that cannot be undone. Looks the same on every platform. */
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const c = useColors();
  const [open, setOpen] = useState<{ q: Question; done: (v: boolean) => void } | null>(null);
  const ask = useCallback((q: Question) => new Promise<boolean>((done) => setOpen({ q, done })), []);
  const answer = (v: boolean) => {
    open?.done(v);
    setOpen(null);
  };
  return (
    <Ctx.Provider value={ask}>
      {children}
      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => answer(false)}>
        <View style={styles.back}>
          {open ? (
            <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: c.bg, borderColor: c.line }]}>
              <Title>{open.q.title}</Title>
              <Body>{open.q.message}</Body>
              <Button label={open.q.yes} onPress={() => answer(true)} style={open.q.danger ? { backgroundColor: c.danger } : undefined} />
              <Button label={open.q.no} quiet onPress={() => answer(false)} />
            </View>
          ) : null}
        </View>
      </Modal>
    </Ctx.Provider>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(10,8,16,0.55)', alignItems: 'center', justifyContent: 'center', padding: space.lg },
  sheet: { width: '100%', maxWidth: 420, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
});
