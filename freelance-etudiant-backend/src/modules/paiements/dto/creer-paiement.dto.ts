import {
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MethodePaiement } from '../enums/statut-transaction.enum';
import { FOURNISSEURS_PAPI, type FournisseurPapi } from '../papi.service';
import { REGEX_NUMERO_MVOLA } from '../../moyens-paiement/enums/type-moyen-paiement.enum';

export class CreerPaiementDto {
  /**
   * SOURCE DE VERITE FINANCIERE : le montant reel facture est TOUJOURS
   * `candidature.prixPropose`, recalcule cote backend depuis la candidature
   * acceptee. Ce champ n'est plus utilise pour fixer le montant : s'il est
   * fourni, il doit correspondre au prix convenu (sinon 400) ; s'il est
   * absent, le backend utilise le prix convenu. Le frontend ne peut donc
   * jamais declarer un montant superieur ou inferieur au prix accepte.
   */
  @ApiPropertyOptional({
    example: 75000,
    description:
      'Optionnel. Doit correspondre au prix convenu (candidature.prixPropose). Le montant reel applique est recalcule par le backend.',
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  montant?: number;

  @ApiProperty({
    enum: MethodePaiement,
    description:
      'papi = paiement en ligne via la passerelle Papi (lien de paiement, mobile money ou carte). mvola = paiement en ligne reel (via l\'API MVola). virement = declaration manuelle d\'un transfert hors plateforme, verifiee par un administrateur. orange_money / airtel_money : indisponible (pas d\'API self-service pour Madagascar).',
  })
  @IsEnum(MethodePaiement)
  methode!: MethodePaiement;

  /**
   * Reference du transfert : obligatoire pour une declaration manuelle
   * (virement), generee par le backend pour MVola.
   */
  @ApiPropertyOptional({
    example: 'MV240815.1234.A56789',
    description: 'Reference du transfert (virement uniquement)',
  })
  @ValidateIf((o) => o.methode === MethodePaiement.VIREMENT)
  @IsString()
  @IsNotEmpty()
  reference?: string;

  /**
   * Moyen de paiement de l'ETUDIANT beneficiaire (optionnel) : les
   * coordonnees sont copiees en snapshot dans la transaction au moment
   * de la creation. Le backend verifie que le moyen appartient bien a
   * l'etudiant de la candidature et qu'il est actif.
   */
  @ApiPropertyOptional({
    example: '018e2b4c-...',
    description:
      "Identifiant du moyen de paiement de l'etudiant beneficiaire (MVola / Orange Money / Airtel Money / compte bancaire). Verifie cote backend : propriete + actif.",
  })
  @IsOptional()
  @IsUUID()
  moyenPaiementId?: string;

  /**
   * Numero MVola du payeur. S'il est absent, le backend utilise le moyen
   * MVola principal actif du client, ou le moyen indique par
   * `moyenPaiementClientId` lorsqu'il est fourni.
   */
  @ApiPropertyOptional({
    example: '0341234567',
    description:
      'Numero MVola ponctuel du payeur. Si absent, le backend utilise le moyen MVola principal actif ou moyenPaiementClientId.',
  })
  @ValidateIf(
    (o) =>
      o.methode === MethodePaiement.MVOLA &&
      !o.moyenPaiementClientId &&
      o.telephoneDebite !== undefined,
  )
  @IsString()
  @Matches(REGEX_NUMERO_MVOLA, {
    message: 'Le numero MVola doit etre au format 034XXXXXXX (ou 032/033)',
  })
  telephoneDebite?: string;

  /**
   * Moyen MVola CLIENT enregistré à utiliser pour un débit direct. S'il
   * est fourni, son numéro remplace `telephoneDebite` après vérification de
   * son propriétaire, de son statut actif et de son type.
   */
  @ApiPropertyOptional({
    example: '018e2b4c-...',
    description:
      "Identifiant d'un moyen MVola du client, enregistré via /moyens-paiement-client. Uniquement pour MVola direct ; si absent et qu'aucun telephoneDebite n'est fourni, le moyen MVola principal actif est utilisé.",
  })
  @IsOptional()
  @IsUUID()
  moyenPaiementClientId?: string;

  /**
   * Papi uniquement : restreint le lien a un operateur (MVOLA,
   * ORANGE_MONEY, AIRTEL_MONEY, BRED = carte bancaire). Absent : le client
   * choisit sur la page Papi.
   */
  @ApiPropertyOptional({
    enum: FOURNISSEURS_PAPI,
    description:
      'Papi uniquement : operateur impose sur la page de paiement (MVOLA, ORANGE_MONEY, AIRTEL_MONEY, BRED = carte). Absent : choix libre sur la page Papi.',
  })
  @ValidateIf((o) => o.methode === MethodePaiement.PAPI && o.fournisseurPapi !== undefined)
  @IsIn(FOURNISSEURS_PAPI)
  fournisseurPapi?: FournisseurPapi;
}
