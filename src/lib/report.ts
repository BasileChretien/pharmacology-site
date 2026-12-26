// The link that reports an error in a lesson: a new issue of the site's public repository, already filled in.
import { REPOSITORY_URL } from '../config';

export function reportUrl(title: string, address: string): string {
  const body = [
    `Leçon : ${address}`,
    '',
    'Passage concerné (copiez la phrase) :',
    '',
    "Ce qui n'est pas juste, et votre source si vous en avez une :",
    '',
  ].join('\n');
  return `${REPOSITORY_URL}/issues/new?${new URLSearchParams({ title: `Erreur dans la leçon « ${title} »`, body })}`;
}
