import { useCallback, useState } from 'react';

// Tracks taps the server hasn't answered yet, so the screen can react at once
// without treating anything as saved.
export function useSendingTaps() {
  const [taps, setTaps] = useState([]);
  const sendTap = useCallback((tap, send) => {
    setTaps((current) => [...current, tap]);
    const finish = () => setTaps((current) => current.filter((entry) => entry !== tap));
    let sent;
    try {
      sent = send();
    } catch (error) {
      finish();
      throw error;
    }
    Promise.resolve(sent).then(finish, finish);
    return sent;
  }, []);
  return [taps, sendTap];
}
