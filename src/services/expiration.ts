import type { Article, StatutPeremption } from '../types/models.ts';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function debutJourLocal(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function parserDateISO(dateStr: string): Date {
  const [annee, mois, jour] = dateStr.split('-').map(Number);
  return new Date(annee, (mois || 1) - 1, jour || 1);
}

export function formaterDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ajouterJours(baseDate: Date, jours: number): string {
  const d = debutJourLocal(baseDate);
  d.setDate(d.getDate() + jours);
  return formaterDateISO(d);
}

export function calculerJoursRestants(
  datePeremption: string,
  aujourdhui: Date = new Date()
): number {
  const cible = parserDateISO(datePeremption);
  const ref = debutJourLocal(aujourdhui);
  return Math.round((cible.getTime() - ref.getTime()) / MS_PER_DAY);
}

export function calculerDureeJours(
  datePeremption: string,
  baseDate: Date = new Date()
): number {
  const diff = calculerJoursRestants(datePeremption, baseDate);
  return Math.max(1, diff);
}

/**
 * Évalue le statut de péremption selon la réglementation belge/européenne :
 * - DLC (Date Limite de Consommation) : statut « À jeter » après la date (risque sanitaire).
 * - DDM (Date de Durabilité Minimale) : statut « À consommer en priorité » après la date, sans danger.
 */
export function evaluerPeremption(
  article: Pick<Article, 'typeDate' | 'datePeremption'>,
  aujourdhui: Date = new Date()
): StatutPeremption {
  const jours = calculerJoursRestants(article.datePeremption, aujourdhui);

  if (article.typeDate === 'DLC') {
    if (jours < 0) {
      const retard = Math.abs(jours);
      return {
        joursRestants: jours,
        niveau: 'rouge',
        code: 'dlc_depassee',
        libelle: `À jeter · DLC dépassée de ${retard} j`,
        descriptionAction: 'Date limite de consommation dépassée : ne pas consommer.',
        prioriteTri: 0,
        estConsommable: false,
      };
    }
    if (jours === 0) {
      return {
        joursRestants: 0,
        niveau: 'rouge',
        code: 'urgent',
        libelle: "Urgent · DLC aujourd'hui",
        descriptionAction: 'À cuisiner ou congeler aujourd’hui.',
        prioriteTri: 1,
        estConsommable: true,
      };
    }
    if (jours <= 2) {
      return {
        joursRestants: jours,
        niveau: 'rouge',
        code: 'urgent',
        libelle: `Urgent · J-${jours} (DLC)`,
        descriptionAction: 'À consommer très rapidement.',
        prioriteTri: 1,
        estConsommable: true,
      };
    }
    if (jours <= 5) {
      return {
        joursRestants: jours,
        niveau: 'orange',
        code: 'bientot',
        libelle: `Bientôt · J-${jours} (DLC)`,
        descriptionAction: 'À prévoir dans les menus de cette semaine.',
        prioriteTri: 3,
        estConsommable: true,
      };
    }
    return {
      joursRestants: jours,
      niveau: 'vert',
      code: 'frais',
      libelle: `Frais · J-${jours}`,
      descriptionAction: 'Stock sain.',
      prioriteTri: 5,
      estConsommable: true,
    };
  }

  // Cas DDM (Date de Durabilité Minimale) : jamais dangereux une fois dépassé
  if (jours < 0) {
    const retard = Math.abs(jours);
    return {
      joursRestants: jours,
      niveau: 'orange',
      code: 'ddm_depassee',
      libelle: `À consommer en priorité · DDM +${retard} j`,
      descriptionAction: 'Encore consommable sans danger : vérifier aspect et goût.',
      prioriteTri: 2,
      estConsommable: true,
    };
  }
  if (jours === 0) {
    return {
      joursRestants: 0,
      niveau: 'orange',
      code: 'bientot',
      libelle: "À consommer en priorité · DDM aujourd'hui",
      descriptionAction: 'Qualité optimale jusqu’à aujourd’hui.',
      prioriteTri: 2,
      estConsommable: true,
    };
  }
  if (jours <= 7) {
    return {
      joursRestants: jours,
      niveau: 'orange',
      code: 'semaine',
      libelle: `Cette semaine · J-${jours} (DDM)`,
      descriptionAction: 'À intégrer prochainement dans un repas.',
      prioriteTri: 4,
      estConsommable: true,
    };
  }

  return {
    joursRestants: jours,
    niveau: 'vert',
    code: 'frais',
    libelle: `Frais · J-${jours}`,
    descriptionAction: 'Bonne conservation.',
    prioriteTri: 5,
    estConsommable: true,
  };
}

export function trierArticlesParUrgence(
  articles: Article[],
  aujourdhui: Date = new Date()
): Array<{ article: Article; statut: StatutPeremption }> {
  return articles
    .map((article) => ({
      article,
      statut: evaluerPeremption(article, aujourdhui),
    }))
    .sort((a, b) => {
      if (a.statut.prioriteTri !== b.statut.prioriteTri) {
        return a.statut.prioriteTri - b.statut.prioriteTri;
      }
      return a.statut.joursRestants - b.statut.joursRestants;
    });
}

export function filtrerAlertesNotifications(
  articles: Article[],
  seuilsJours: number[],
  aujourdhui: Date = new Date()
): Array<{ article: Article; statut: StatutPeremption; seuilDeclenche: string }> {
  if (!seuilsJours.length) return [];
  const maxSeuil = Math.max(...seuilsJours);
  const tries = trierArticlesParUrgence(
    articles.filter((a) => a.statut === 'actif' && a.quantite > 0),
    aujourdhui
  );

  return tries
    .filter(({ statut }) => {
      if (statut.joursRestants < 0) return true;
      if (seuilsJours.includes(statut.joursRestants)) return true;
      return statut.joursRestants <= maxSeuil && statut.niveau !== 'vert';
    })
    .map(({ article, statut }) => {
      let seuilDeclenche = `J-${statut.joursRestants}`;
      if (statut.joursRestants < 0) {
        seuilDeclenche = article.typeDate === 'DLC' ? 'DLC dépassée' : 'DDM dépassée';
      } else if (statut.joursRestants === 0) {
        seuilDeclenche = 'Jour J';
      }
      return { article, statut, seuilDeclenche };
    });
}

export function formaterDateFR(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formaterEuros(montant: number): string {
  return new Intl.NumberFormat('fr-BE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(montant) ? montant : 0);
}
