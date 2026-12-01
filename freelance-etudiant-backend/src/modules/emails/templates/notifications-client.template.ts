import { echapperHtml, nettoyerSujet, urlHttpSure } from '../../../common/utils/html.util';
import {
  boutonAction,
  COULEURS,
  enteteEmail,
  envelopperEmail,
} from './email-layout';

interface NotificationClientData {
  nomClient?: string;
  titre: string;
  nomEtudiant: string;
  date: Date | string;
  lienKianja: string;
}

export type EmailNouvelleCandidatureClientData = NotificationClientData;
export type EmailNouvelleLivraisonClientData = NotificationClientData;
export type EmailDemandeServiceAccepteeClientData = NotificationClientData;

function formaterDate(date: Date | string): string {
  const valeur = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(valeur.getTime())) {
    return String(date);
  }

  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Indian/Antananarivo',
  }).format(valeur);
}

function creerEmailClient(
  data: NotificationClientData,
  evenement: string,
  sujet: string,
  message: string,
  libelleBouton: string,
) {
  const date = formaterDate(data.date);
  const salutation = data.nomClient
    ? `Bonjour ${data.nomClient},`
    : 'Bonjour,';
  const url = urlHttpSure(data.lienKianja);
  const safeUrl = echapperHtml(url);

  const html = envelopperEmail(`
    ${enteteEmail(evenement, {
      texte: 'Information',
      couleurBg: '#fef3c7',
      couleurTexte: '#92400e',
    })}
    <tr>
      <td style="padding:16px 28px 8px 28px;">
        <p style="margin:0 0 16px 0;font-size:15px;color:${COULEURS.encre};line-height:1.6;">
          ${echapperHtml(salutation)}
        </p>
        <p style="margin:0 0 16px 0;font-size:15px;color:${COULEURS.encre};line-height:1.6;">
          ${message}
        </p>
        <div style="background:#faf7f0;border:1px solid ${COULEURS.bordure};border-radius:8px;padding:18px 20px;margin:20px 0;">
          <p style="margin:0 0 12px 0;font-size:16px;font-weight:bold;color:${COULEURS.encre};">
            ${echapperHtml(data.titre)}
          </p>
          <p style="margin:0 0 8px 0;font-size:14px;color:${COULEURS.texteSecondaire};">
            <strong>Étudiant :</strong> ${echapperHtml(data.nomEtudiant)}
          </p>
          <p style="margin:0;font-size:14px;color:${COULEURS.texteSecondaire};">
            <strong>Date :</strong> ${echapperHtml(date)}
          </p>
        </div>
        <p style="margin:0 0 8px 0;font-size:14px;color:${COULEURS.texteSecondaire};line-height:1.6;">
          Vous pouvez consulter les détails depuis votre espace Kianja.
        </p>
      </td>
    </tr>
    ${boutonAction(libelleBouton, data.lienKianja)}
    <tr>
      <td style="padding:4px 28px 24px 28px;">
        <p style="margin:0;font-size:12px;color:${COULEURS.texteSecondaire};line-height:1.6;">
          Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br/>
          <a href="${safeUrl}" style="color:${COULEURS.ocre};word-break:break-all;">${safeUrl}</a>
        </p>
      </td>
    </tr>
  `);

  const text = `${salutation}

${message.replace(/<[^>]*>/g, '')}

${data.titre}
Étudiant : ${data.nomEtudiant}
Date : ${date}

Consultez les détails depuis votre espace Kianja :
${url}

L'équipe Kianja`;

  return { subject: nettoyerSujet(sujet), html, text };
}

export function templateNouvelleCandidatureClient(
  data: EmailNouvelleCandidatureClientData,
) {
  return creerEmailClient(
    data,
    'Nouvelle candidature',
    'Kianja — Nouvelle candidature pour votre mission',
    `Un étudiant vient de candidater à votre mission.`,
    'Consulter la candidature',
  );
}

export function templateNouvelleLivraisonClient(
  data: EmailNouvelleLivraisonClientData,
) {
  return creerEmailClient(
    data,
    'Nouvelle livraison disponible',
    'Kianja — Nouvelle livraison à consulter',
    `Une nouvelle livraison est disponible pour votre mission.`,
    'Consulter la livraison',
  );
}

export function templateNouvelleVersionLivraisonClient(
  data: EmailNouvelleLivraisonClientData & { numeroVersion?: number },
) {
  const versionLabel = data.numeroVersion ? ` (V${data.numeroVersion})` : '';
  return creerEmailClient(
    data,
    `Nouvelle version livrée${versionLabel}`,
    `Kianja — Nouvelle version soumise${versionLabel}`,
    `L'étudiant a soumis une nouvelle version${versionLabel} de sa livraison suite à votre demande de correction.`,
    'Examiner la nouvelle version',
  );
}

export function templateDemandeServiceAccepteeClient(
  data: EmailDemandeServiceAccepteeClientData,
) {
  return creerEmailClient(
    data,
    'Demande de service acceptée',
    'Kianja — Votre demande de service a été acceptée',
    `L'étudiant a accepté votre demande de service.`,
    'Consulter la demande',
  );
}

export interface EmailEtudiantLivraisonData {
  nomEtudiant?: string;
  titreMission: string;
  nomClient: string;
  numeroVersion?: number;
  commentaireCorrection?: string;
  lienKianja: string;
}

export function templateCorrectionDemandeeEtudiant(
  data: EmailEtudiantLivraisonData,
) {
  const salutation = data.nomEtudiant
    ? `Bonjour ${data.nomEtudiant},`
    : 'Bonjour,';
  const versionLabel = data.numeroVersion ? `V${data.numeroVersion}` : 'actuelle';
  const url = urlHttpSure(data.lienKianja);
  const safeUrl = echapperHtml(url);
  const subject = nettoyerSujet(
    `Kianja — Correction demandée pour « ${data.titreMission} »`,
  );

  const html = envelopperEmail(`
    ${enteteEmail('Correction demandée', {
      texte: `Version ${versionLabel}`,
      couleurBg: '#fee2e2',
      couleurTexte: '#991b1b',
    })}
    <tr>
      <td style="padding:16px 28px 8px 28px;">
        <p style="margin:0 0 16px 0;font-size:15px;color:${COULEURS.encre};line-height:1.6;">
          ${echapperHtml(salutation)}
        </p>
        <p style="margin:0 0 16px 0;font-size:15px;color:${COULEURS.encre};line-height:1.6;">
          <strong>${echapperHtml(data.nomClient)}</strong> a examiné votre livraison (${echapperHtml(versionLabel)}) et souhaite des ajustements pour la mission :
        </p>
        <div style="background:#faf7f0;border:1px solid ${COULEURS.bordure};border-radius:8px;padding:18px 20px;margin:20px 0;">
          <p style="margin:0 0 10px 0;font-size:16px;font-weight:bold;color:${COULEURS.encre};">
            ${echapperHtml(data.titreMission)}
          </p>
          ${
            data.commentaireCorrection
              ? `<p style="margin:0;font-size:14px;color:${COULEURS.texteSecondaire};white-space:pre-line;">${echapperHtml(data.commentaireCorrection)}</p>`
              : ''
          }
        </div>
        <p style="margin:0 0 8px 0;font-size:14px;color:${COULEURS.texteSecondaire};line-height:1.6;">
          Consultez les remarques, échangez avec le client si besoin et soumettez une nouvelle version depuis votre espace Kianja.
        </p>
      </td>
    </tr>
    ${boutonAction('Voir les remarques', data.lienKianja)}
    <tr>
      <td style="padding:4px 28px 24px 28px;">
        <p style="margin:0;font-size:12px;color:${COULEURS.texteSecondaire};line-height:1.6;">
          Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br/>
          <a href="${safeUrl}" style="color:${COULEURS.ocre};word-break:break-all;">${safeUrl}</a>
        </p>
      </td>
    </tr>
  `);

  const text = `${salutation}

${data.nomClient} a demandé une correction sur votre livraison (${versionLabel}) pour "${data.titreMission}".
${data.commentaireCorrection ? `\nRemarques :\n${data.commentaireCorrection}\n` : ''}
Consultez les détails et soumettez une nouvelle version :
${url}

L'équipe Kianja`;

  return { subject, html, text };
}

export function templateLivraisonAccepteeEtudiant(
  data: EmailEtudiantLivraisonData,
) {
  const salutation = data.nomEtudiant
    ? `Bonjour ${data.nomEtudiant},`
    : 'Bonjour,';
  const url = urlHttpSure(data.lienKianja);
  const safeUrl = echapperHtml(url);
  const subject = nettoyerSujet(
    `Kianja — Livraison acceptée pour « ${data.titreMission} »`,
  );

  const html = envelopperEmail(`
    ${enteteEmail('Livraison acceptée !', {
      texte: 'Validée',
      couleurBg: '#dcfce7',
      couleurTexte: '#15803d',
    })}
    <tr>
      <td style="padding:16px 28px 8px 28px;">
        <p style="margin:0 0 16px 0;font-size:15px;color:${COULEURS.encre};line-height:1.6;">
          ${echapperHtml(salutation)}
        </p>
        <p style="margin:0 0 16px 0;font-size:15px;color:${COULEURS.encre};line-height:1.6;">
          Bonne nouvelle ! <strong>${echapperHtml(data.nomClient)}</strong> a accepté votre livraison pour la mission :
        </p>
        <div style="background:#faf7f0;border-left:4px solid ${COULEURS.succes};padding:14px 18px;border-radius:4px;margin:20px 0;">
          <p style="margin:0;font-size:16px;font-weight:bold;color:${COULEURS.encre};">
            ${echapperHtml(data.titreMission)}
          </p>
        </div>
        <p style="margin:0 0 8px 0;font-size:14px;color:${COULEURS.texteSecondaire};line-height:1.6;">
          La livraison est désormais validée et la libération des fonds ainsi que la clôture du projet suivent leur cours sur Kianja.
        </p>
      </td>
    </tr>
    ${boutonAction('Consulter la livraison', data.lienKianja, COULEURS.succes)}
    <tr>
      <td style="padding:4px 28px 24px 28px;">
        <p style="margin:0;font-size:12px;color:${COULEURS.texteSecondaire};line-height:1.6;">
          Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br/>
          <a href="${safeUrl}" style="color:${COULEURS.ocre};word-break:break-all;">${safeUrl}</a>
        </p>
      </td>
    </tr>
  `);

  const text = `${salutation}

Bonne nouvelle ! ${data.nomClient} a accepté votre livraison pour la mission "${data.titreMission}".

Consultez le suivi sur votre espace Kianja :
${url}

L'équipe Kianja`;

  return { subject, html, text };
}
