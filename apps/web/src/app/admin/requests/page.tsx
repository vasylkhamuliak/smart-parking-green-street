import { redirect } from 'next/navigation';

/** The former address of the list, kept for saved links. */
export default function Page() {
  redirect('/admin');
}
