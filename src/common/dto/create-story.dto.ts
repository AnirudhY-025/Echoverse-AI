import { IsString, MinLength } from 'class-validator';

export class CreateStoryDto {
  @IsString()
  @MinLength(10, { message: 'Give the CEO agent enough to work with — at least 10 characters.' })
  prompt: string;
}
