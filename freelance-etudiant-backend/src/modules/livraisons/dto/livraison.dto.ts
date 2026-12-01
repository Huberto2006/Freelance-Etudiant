import {
  MESSAGE_URL_DOCUMENT_UPLOAD,
  REGEX_URL_DOCUMENT_UPLOAD,
} from '../../../common/utils/upload-url.util';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

/**
 * Piece jointe d'une livraison ou d'une demande de correction.
 * L'URL est celle retournee par POST /uploads/document (chemin relatif,
 * ex. /uploads/documents/xxx.zip).
 */
export class PieceJointeLivraisonDto {
  @ApiProperty({ example: '/uploads/documents/<uuid>.zip' })
  @IsString()
  @MaxLength(300)
  @Matches(REGEX_URL_DOCUMENT_UPLOAD, { message: MESSAGE_URL_DOCUMENT_UPLOAD })
  url!: string;

  @ApiProperty({ example: 'projet-final.zip' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nom!: string;

  @ApiProperty({ required: false, example: 1048576 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50 * 1024 * 1024)
  tailleOctets?: number;
}

export class CreerLivraisonDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @Matches(REGEX_URL_DOCUMENT_UPLOAD, { message: MESSAGE_URL_DOCUMENT_UPLOAD })
  fichierUrl?: string;

  @ApiProperty({
    required: false,
    description:
      'URL du depot (GitHub/GitLab) du livrable. Doit etre une URL http(s) valide.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\/[^\s]+$/i, {
    message: 'Le lien du livrable doit être une URL valide.',
  })
  lienLivrable?: string;

  @ApiProperty({ required: false, enum: ['github', 'gitlab'] })
  @IsOptional()
  @IsString()
  @Matches(/^(github|gitlab)$/i, {
    message: 'La plateforme doit être GitHub ou GitLab.',
  })
  plateforme?: 'github' | 'gitlab';

  @ApiProperty({ required: false, example: 'main' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  branche?: string;

  @ApiProperty({
    required: false,
    type: [PieceJointeLivraisonDto],
    description:
      'Pieces jointes d une livraison par fichiers (retours de POST /uploads/document).',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10, { message: 'Maximum 10 pièces jointes par livraison.' })
  @ValidateNested({ each: true })
  @Type(() => PieceJointeLivraisonDto)
  piecesJointes?: PieceJointeLivraisonDto[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  commentaireLivraison?: string;
}

export class SauvegarderBrouillonLivraisonDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @Matches(REGEX_URL_DOCUMENT_UPLOAD, { message: MESSAGE_URL_DOCUMENT_UPLOAD })
  fichierUrl?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\/[^\s]+$/i, {
    message: 'Le lien du livrable doit être une URL valide.',
  })
  lienLivrable?: string;

  @ApiProperty({ required: false, enum: ['github', 'gitlab'] })
  @IsOptional()
  @IsString()
  @Matches(/^(github|gitlab)$/i, {
    message: 'La plateforme doit être GitHub ou GitLab.',
  })
  plateforme?: 'github' | 'gitlab';

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  branche?: string;

  @ApiProperty({ required: false, type: [PieceJointeLivraisonDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10, { message: 'Maximum 10 pièces jointes par livraison.' })
  @ValidateNested({ each: true })
  @Type(() => PieceJointeLivraisonDto)
  piecesJointes?: PieceJointeLivraisonDto[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  commentaireLivraison?: string;
}

export class DemanderCorrectionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'Veuillez décrire les modifications attendues.' })
  @MaxLength(5000)
  commentaireCorrection!: string;

  @ApiProperty({
    required: false,
    type: [PieceJointeLivraisonDto],
    description: 'Fichiers ou captures explicatives joints par le client.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10, { message: 'Maximum 10 pièces jointes par livraison.' })
  @ValidateNested({ each: true })
  @Type(() => PieceJointeLivraisonDto)
  piecesJointes?: PieceJointeLivraisonDto[];
}

export class EnvoyerMessageLivraisonDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  contenu?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @Matches(REGEX_URL_DOCUMENT_UPLOAD, { message: MESSAGE_URL_DOCUMENT_UPLOAD })
  pieceJointeUrl?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  pieceJointeNom?: string;
}

export class PaginationLivraisonDto {
  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiProperty({ required: false, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
