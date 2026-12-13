import { useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { parseWidgetURL, type WidgetRoute } from '../data/widget-snapshot';

export default function useWidgetLinks(ready: boolean, onTarget: (target: WidgetRoute) => void) {
  const [pending, setPending] = useState<WidgetRoute | null>(null);
  const latest = useRef(onTarget); latest.current = onTarget;
  useEffect(() => {
    let active = true, receivedLiveLink = false;
    const subscription = Linking.addEventListener('url', event => {
      const target = parseWidgetURL(event.url);
      if (active && target) { receivedLiveLink = true; setPending(target); }
    });
    void Linking.getInitialURL().then(url => {
      if (!active || receivedLiveLink) return;
      const target = parseWidgetURL(url);
      if (target) setPending(target);
    }).catch(() => { /* No initial link: ordinary app startup remains available. */ });
    return () => { active = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (!ready || !pending) return;
    latest.current(pending);
    setPending(null);
  }, [ready, pending]);
  // Only an actual widget route takes priority over other presentations.
  return pending !== null;
}
