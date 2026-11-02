import { Transform } from "class-transformer"
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator"

const trimString = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value

export class CreatePollDto {
  @Transform(trimString)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  question!: string

  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value.map((v) => (typeof v === "string" ? v.trim() : v)) : value
  )
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(4)
  @ArrayUnique((option: unknown) => (typeof option === "string" ? option.toLowerCase() : option))
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(80, { each: true })
  options!: string[]

  @IsOptional()
  @IsDateString()
  endsAt?: string
}