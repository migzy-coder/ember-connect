import { createFileRoute } from "@tanstack/react-router";
import { BackHeader, Screen } from "@/components/ember/Screen";
import { useLocale } from "@/lib/locale";

const pages = {
  privacy: {
    en: { title: "Privacy policy", intro: "What Ember processes and where your information goes.", sections: [
      ["Information we handle", "Ember processes your account name and email through Clerk so you can sign in. Reminder text, notes, photos, audio recordings, attachments, and preferences are stored locally on your device (using IndexedDB and browser storage) and, when you are signed in, synced privately to your Ember account across your devices. Avoid storing highly sensitive information in Ember."],
      ["Reminders and notifications", "Reminder schedules are kept on your device. Notifications depend on your browser or operating system permissions and the app runtime; delivery is not guaranteed if the app is closed, the device is offline, or the operating system restricts background activity."],
      ["Optional AI reflection", "If you explicitly request a reflection, Ember sends the title and text of that catch to Google Gemini through our server to generate questions. Do not request a reflection for content you do not want processed by Google. The request is authenticated; the API key stays on our server."],
      ["Email and service providers", "Clerk provides sign-in and account services. Brevo sends authentication emails and a welcome email when configured. Cloudflare hosts Ember and may process technical request data needed to operate and protect the service. Each provider processes data under its own terms and privacy information."],
      ["Retention and your choices", "Local catches remain in this browser/device until you delete them or clear the app’s site data. Removing a catch in Ember removes its local copy. To ask about account data or request help, contact contact@miguelyango.com. Deleting browser data can permanently remove local catches."],
      ["Children and changes", "Ember is not designed for children under 13. We may revise this policy as the service changes; the date below identifies the latest revision. This policy describes the current implementation, not features that are planned but unavailable."],
    ] },
    fr: { title: "Politique de confidentialité", intro: "Les données traitées par Ember et leur utilisation.", sections: [
      ["Données traitées", "Ember traite votre nom de compte et votre adresse e-mail par l’intermédiaire de Clerk pour la connexion. Le texte des rappels, notes, photos, enregistrements vocaux, pièces jointes et préférences sont conservés localement sur votre appareil (IndexedDB et stockage du navigateur) et synchronisés de manière privée avec votre compte Ember lorsque vous êtes connecté. Évitez d’enregistrer des informations très sensibles dans Ember."],
      ["Rappels et notifications", "Les rappels sont enregistrés sur votre appareil. Les notifications dépendent des autorisations du navigateur ou du système et de l’exécution de l’application. Leur livraison n’est pas garantie si l’application est fermée, si l’appareil est hors ligne ou si le système limite son activité en arrière-plan."],
      ["Réflexion IA facultative", "Lorsque vous demandez explicitement une réflexion, Ember envoie le titre et le texte de la pensée à Google Gemini par l’intermédiaire de notre serveur afin de générer des questions. Ne demandez pas de réflexion pour un contenu que vous ne souhaitez pas transmettre à Google. La requête est authentifiée et la clé API reste sur notre serveur."],
      ["E-mail et prestataires", "Clerk fournit les services de connexion et de compte. Brevo envoie les e-mails d’authentification et de bienvenue lorsque le service est configuré. Cloudflare héberge Ember et peut traiter les données techniques des requêtes nécessaires au fonctionnement et à la sécurité du service. Chaque prestataire traite les données selon ses propres conditions et informations de confidentialité."],
      ["Conservation et choix", "Les pensées restent sur cet appareil et dans ce navigateur jusqu’à leur suppression ou à l’effacement des données du site. La suppression d’une pensée dans Ember supprime sa copie locale. Pour toute question concernant votre compte ou pour demander de l’aide, écrivez à contact@miguelyango.com. L’effacement des données du navigateur peut supprimer définitivement les pensées locales."],
      ["Enfants et mises à jour", "Ember n’est pas conçu pour les enfants de moins de 13 ans. Cette politique peut évoluer avec le service ; la date ci-dessous indique sa dernière mise à jour. Elle décrit le fonctionnement actuel, et non les fonctionnalités prévues mais indisponibles."],
    ] },
  },
  terms: {
    en: { title: "Terms of use", intro: "Rules for using the Ember reminder app.", sections: [
      ["Using Ember", "Ember helps you capture personal thoughts and set reminders. You are responsible for your account, the content you enter, and keeping access to your device and account secure. Use the app lawfully and do not attempt to disrupt or misuse the service."],
      ["Your content and device storage", "Your catches are stored locally on your device/browser and are not currently backed up or synced by Ember. You are responsible for keeping your own copies of anything important. Clearing browser or app data, changing devices, or uninstalling the app may remove your catches."],
      ["Reminder availability", "Ember cannot guarantee that a reminder or notification will appear at a particular time. Delivery depends on your device, browser, notification permissions, connectivity, and whether the app can run. Do not rely on Ember for emergencies, safety-critical tasks, or medical treatment."],
      ["AI reflections", "AI reflections are optional prompts generated by a third-party service from the catch you submit. They may be incomplete or incorrect and are not professional advice. You decide whether to use them."],
      ["Plans and payments", "At this time, Ember’s paid plans and payment checkout are not active. No payment is required to use the currently available features. If paid plans are introduced, applicable pricing and terms will be presented before purchase."],
      ["Availability and changes", "We may update or suspend parts of Ember to maintain or improve the service. Ember is provided as available, subject to applicable law. To contact the operator, email contact@miguelyango.com. These terms were last updated December 18, 2026."],
    ] },
    fr: { title: "Conditions d’utilisation", intro: "Règles d’utilisation de l’application de rappels Ember.", sections: [
      ["Utiliser Ember", "Ember vous aide à enregistrer des pensées personnelles et à programmer des rappels. Vous êtes responsable de votre compte, du contenu saisi et de la sécurité de votre appareil et de votre compte. Utilisez l’application conformément à la loi et ne cherchez pas à perturber ou détourner le service."],
      ["Votre contenu et le stockage local", "Vos pensées sont enregistrées localement sur l’appareil ou dans le navigateur ; elles ne sont actuellement ni sauvegardées ni synchronisées par Ember. Conservez vos propres copies des informations importantes. L’effacement des données, le changement d’appareil ou la désinstallation peuvent supprimer vos pensées."],
      ["Disponibilité des rappels", "Ember ne garantit pas l’affichage d’un rappel ou d’une notification à une heure précise. La livraison dépend de l’appareil, du navigateur, des autorisations, de la connexion et de la possibilité d’exécution de l’application. N’utilisez pas Ember pour les urgences, les tâches critiques pour la sécurité ou les soins médicaux."],
      ["Réflexions IA", "Les réflexions IA sont des suggestions facultatives produites par un service tiers à partir de la pensée que vous transmettez. Elles peuvent être incomplètes ou inexactes et ne constituent pas un avis professionnel. Vous choisissez de les utiliser ou non."],
      ["Offres et paiements", "À ce jour, les offres payantes et le paiement en ligne Ember ne sont pas activés. Aucun paiement n’est nécessaire pour utiliser les fonctionnalités disponibles. Si des offres payantes sont lancées, les tarifs et conditions applicables seront présentés avant tout achat."],
      ["Disponibilité et modifications", "Nous pouvons modifier ou suspendre certaines fonctions pour maintenir ou améliorer le service. Ember est fourni selon sa disponibilité et dans les limites prévues par la loi applicable. Contact : contact@miguelyango.com. Mise à jour : 18 décembre 2026."],
    ] },
  },
  cookies: {
    en: { title: "Cookies and local storage", intro: "How Ember keeps the app working on your device.", sections: [
      ["Local storage", "Ember uses browser local storage and IndexedDB to keep your catches, voice recordings, photos, drafts, language and appearance preferences, and reminder settings on your device offline, and syncs catches and media to your signed-in Ember account."],
      ["Authentication cookies", "When sign-in is configured, Clerk may use cookies or similar browser storage to keep your session secure and remember that you are signed in. These are used for authentication and app operation."],
      ["No advertising cookies", "Ember does not currently use advertising cookies or cross-site ad tracking. Cloudflare may process technical connection data to host and secure the app."],
      ["Managing local data", "You can remove local data through your browser’s site-data settings. Doing so may delete catches and preferences saved on this device. You can sign out of your Ember account from the account controls."],
    ] },
    fr: { title: "Cookies et stockage local", intro: "Comment Ember fonctionne sur votre appareil.", sections: [
      ["Stockage local", "Ember utilise le stockage local du navigateur et IndexedDB pour conserver hors ligne sur votre appareil vos pensées, vocaux, photos, brouillons, préférences et réglages de rappel, et synchronise vos pensées et médias avec votre compte Ember connecté."],
      ["Cookies d’authentification", "Lorsque la connexion est configurée, Clerk peut utiliser des cookies ou un stockage similaire pour sécuriser la session et mémoriser votre connexion. Ces éléments servent à l’authentification et au fonctionnement de l’application."],
      ["Pas de cookies publicitaires", "Ember n’utilise actuellement pas de cookies publicitaires ni de suivi publicitaire entre sites. Cloudflare peut traiter des données techniques de connexion pour héberger et sécuriser l’application."],
      ["Gérer les données locales", "Vous pouvez supprimer les données locales depuis les réglages de données du site de votre navigateur. Cela peut effacer les pensées et préférences enregistrées sur cet appareil. Vous pouvez vous déconnecter depuis les contrôles du compte Ember."],
    ] },
  },
  notice: {
    en: { title: "Legal notice", intro: "Operator and contact details for Ember.", sections: [
      ["Publisher", "Ember is published and operated by Miguel Yango. Contact email: contact@miguelyango.com."],
      ["Hosting", "The Ember web app is hosted using Cloudflare infrastructure."],
      ["Service information", "Ember is currently a mobile-first reminder app. Desktop functionality, cloud sync, subscriptions, and payment checkout are not currently available. The app’s legal and privacy information describes the service as it currently operates."],
      ["Applicable information", "Ember is intended for use in Cameroon and elsewhere. This notice does not replace advice about the laws applicable to your particular situation. For questions, contact contact@miguelyango.com."],
    ] },
    fr: { title: "Mentions légales", intro: "Éditeur et contact d’Ember.", sections: [
      ["Éditeur", "Ember est publié et exploité par Miguel Yango. Contact : contact@miguelyango.com."],
      ["Hébergement", "L’application Web Ember est hébergée sur l’infrastructure Cloudflare."],
      ["Informations sur le service", "Ember est actuellement une application de rappels conçue d’abord pour les téléphones. La version ordinateur, la synchronisation cloud, les abonnements et le paiement ne sont pas encore disponibles. Les informations juridiques et de confidentialité décrivent le fonctionnement actuel du service."],
      ["Informations applicables", "Ember est destiné à être utilisé au Cameroun et ailleurs. Cette notice ne remplace pas un conseil sur les lois applicables à votre situation. Pour toute question, contactez contact@miguelyango.com."],
    ] },
  },
} as const;

export const Route = createFileRoute("/legal/$page")({ component: LegalPage });
function LegalPage() {
  const { page } = Route.useParams();
  const { locale } = useLocale();
  const content = pages[page as keyof typeof pages]?.[locale];
  if (!content) return <Screen><BackHeader to="/profile" title={locale === "fr" ? "Informations légales" : "Legal information"} /><p>{locale === "fr" ? "Cette page n’existe pas." : "This page does not exist."}</p></Screen>;
  return <Screen><BackHeader to="/profile" title={locale === "fr" ? "Informations légales" : "Legal information"} /><header className="mb-7"><p className="text-sm text-muted-foreground">Ember · {locale === "fr" ? "Dernière mise à jour : 18 décembre 2026" : "Last updated: December 18, 2026"}</p><h1 className="mt-3 text-3xl font-bold tracking-tight">{content.title}</h1><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{content.intro}</p></header><div className="space-y-6">{content.sections.map(([title, body]) => <section key={title}><h2 className="text-base font-semibold">{title}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p></section>)}</div><p className="mt-8 border-t border-border pt-5 text-xs text-muted-foreground"><a className="underline underline-offset-4" href="mailto:contact@miguelyango.com">contact@miguelyango.com</a>{locale === "fr" ? " · Politique camerounaise sur les données : " : " · Cameroon personal data law: "}<a className="underline underline-offset-4" href="https://www.prc.cm/fr/actualites/actes/lois/7588" target="_blank" rel="noreferrer">{locale === "fr" ? "Loi n° 2024/017" : "Law No. 2024/017"}</a></p></Screen>;
}
