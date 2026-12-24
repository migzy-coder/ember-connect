import { createFileRoute } from '@tanstack/react-router';
import { Sparkles } from 'lucide-react';
import { BackHeader, Screen } from '@/components/ember/Screen';
import { pageHead } from '@/components/ember/meta';
export const Route = createFileRoute('/plans')({ head: () => pageHead('Ember plans', 'Ember is free while we gather feedback.'), component: Plans });
function Plans() {
  return <Screen><BackHeader to="/profile" backLabel="Profile" title="Plans" /><div className="my-auto py-8"><Sparkles className="mb-5 size-8 text-sage" /><h2 className="text-[30px] font-semibold leading-tight">All Ember features,<br />free for now.</h2><p className="mt-4 text-sm leading-relaxed text-muted-foreground">We’re gathering feedback before turning on subscriptions. Reminders, voice capture, routines and the other available tools are open to everyone. Paid plans and checkout are not active.</p></div></Screen>;
}
