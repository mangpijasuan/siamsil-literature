/**
 * The word SIAMSIL in Siamsil Technologies' own lettering: wide, angular capitals with diagonal cuts. Drawn for Siamsil as
 * shapes, so it needs no font file or font licence. It takes the text color.
 */
export default function SiamsilLettering({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 776 100" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M4 17Q9 0 28 0H122Q119 17 104 17ZM0 24L24 41H94Q122 41 122 76L98 59H28Q0 59 0 24ZM118 83Q113 100 94 100H0Q3 83 18 83ZM142 0H159V100H142ZM237 0H257L315 100H294L247 19L225.5 56L211.5 44ZM201 62H265L274 78H212L200 100H179ZM335 0H357L402 54L447 0H469L402 80ZM335 11L352 31V100H335ZM469 11L452 31V100H469ZM493 17Q498 0 517 0H611Q608 17 593 17ZM489 24L513 41H583Q611 41 611 76L587 59H517Q489 59 489 24ZM607 83Q602 100 583 100H489Q492 83 507 83ZM631 0H648V100H631ZM668 0H685V63L668 75ZM668 83L685 71V83H776Q773 100 758 100H668Z" />
  </svg>;
}
