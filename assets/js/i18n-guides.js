/*
 * CoaDesk — EN / ES / FR text for the shared boxes on the guide pages (guide.*):
 * the Pro button beside the one-click sample button, the call-to-action card under each
 * guide and the "other tools from the same maker" box. The one-click button and the line
 * under it reuse landing.* from i18n-firstrun.js, so a guide says exactly what the landing
 * page says. Same rules as i18n-dict.js: every language carries the same keys; the test
 * suite checks this. The article text itself is in the page, one block per language.
 */
(function (root) {
  'use strict';
  var NS = root.CD;
  if (!NS || !NS.I18n) return;
  NS.I18n.register({
    "en": {
      "guide.pro": "See Solo pricing",
      "guide.cta.h": "Run this checklist on a sample workspace",
      "guide.cta.p": "CoaDesk compares recorded results with the specification version each customer signed, prints the certificate and the decision with the rule that produced it, and keeps the hold in the audit log. It runs in your browser: no account, nothing uploaded.",
      "guide.sib.h": "Other tools from the same maker",
      "guide.sib.al": "AllergenLedger: allergen matrix, supplier evidence and label audit",
      "guide.sib.cert": "CertLedger: supplier certificate expiry tracking and audit packs"
    },
    "es": {
      "guide.pro": "Ver el precio de Solo",
      "guide.cta.h": "Aplique esta lista en un espacio de ejemplo",
      "guide.cta.p": "CoaDesk compara los resultados registrados con la versión de especificación que firmó cada cliente, imprime el certificado y la decisión con la regla que la produjo, y guarda la retención en el registro de auditoría. Funciona en su navegador: sin cuenta y sin subir nada.",
      "guide.sib.h": "Otras herramientas del mismo creador",
      "guide.sib.al": "AllergenLedger: matriz de alérgenos, evidencia de proveedores y auditoría de etiquetas",
      "guide.sib.cert": "CertLedger: seguimiento de vencimientos de certificados de proveedores y paquetes de auditoría"
    },
    "fr": {
      "guide.pro": "Voir le tarif Solo",
      "guide.cta.h": "Appliquez cette liste à un espace d’exemple",
      "guide.cta.p": "CoaDesk compare les résultats enregistrés à la version de spécification signée par chaque client, imprime le certificat et la décision avec la règle qui l’a produite, et garde le blocage dans le journal d’audit. Tout se passe dans votre navigateur : pas de compte, rien n’est envoyé.",
      "guide.sib.h": "Autres outils du même éditeur",
      "guide.sib.al": "AllergenLedger : matrice allergènes, preuves fournisseurs et contrôle d’étiquette",
      "guide.sib.cert": "CertLedger : suivi des échéances des certificats fournisseurs et dossiers d’audit"
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
