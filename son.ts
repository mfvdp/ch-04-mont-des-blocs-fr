// Les sons du jeu : courts, fabriqués par le programme, sans fichiers audio et sans lecture bloquante (tout se joue en
// arrière-plan). Chaque son est un tampon fait d'étapes. Une étape a 12 octets : forme d'onde, hauteur,
// durée et volume.
let sonActif = true
let dernierChapitreFilm = -1
let sonCreuser = music.createSoundEffect(WaveShape.Noise, 600, 130, 70, 0, 75,
    SoundExpressionEffect.None, InterpolationCurve.Curve)
let sonPoser = music.createSoundEffect(WaveShape.Triangle, 330, 180, 80, 0, 100,
    SoundExpressionEffect.None, InterpolationCurve.Curve)
// On creuse et on pose souvent des blocs. Le jeu ne recalcule donc les étapes de ces sons que si le volume change.
let etapesCreuser: Buffer = null
let etapesPoser: Buffer = null
let volumeEtapes = -1
// Mélodies : chaque nombre est une hauteur en hertz, 0 est un silence.
let sonReussite = [523, 0, 784, 1047]
let sonCristal = [659, 784, 988, 1319]
let melodieFilm = [262, 392, 523, 0, 784, 659, 587, 523]
// Les sons encore en cours et le moment où chacun se termine.
let sonsEnCours: Buffer[] = []
let finSonMs: number[] = []
let dernierNettoyage = 0

// Arrête la sortie du son. Sur le Calliope mini, c'est seulement un frein d'urgence (voir envoyerSon) : juste après un
// arrêt, la sortie du son reçoit un bloc vide et peut rester bloquée jusqu'au redémarrage. Chaque nouveau son resterait
// alors en mémoire, jusqu'à ce qu'elle soit pleine et que le jeu plante.
//% shim=music::stopPlaying
function arreterSortieSon() { }

// Le rapport de mémoire du Calliope mini : nombre de nettoyages (octet 0), taille de la mémoire (octet 8) et octets
// libres (octet 12). Dans le simulateur, il n'y a pas de rapport (null).
//% shim=pxt::getGCStats
function rapportMemoire(): Buffer { return null }

// Donne un son à la sortie du son. Elle lit le tampon pendant qu'elle joue, et faireTaire écrit dedans. Il ne faut donc
// jamais donner un tampon dont on a encore besoin.
function envoyerSon(son: Buffer) {
    let maintenant = control.millis()
    for (let i = sonsEnCours.length - 1; i >= 0; i--) {
        if (finSonMs[i] <= maintenant) {
            sonsEnCours.removeAt(i)
            finSonMs.removeAt(i)
        }
    }
    // Frein d'urgence : s'il reste moins d'un huitième de la mémoire, la sortie du son s'arrête, au plus une
    // fois par nettoyage.
    let rapport = rapportMemoire()
    if (rapport && rapport.getNumber(NumberFormat.UInt32LE, 12) * 8 < rapport.getNumber(NumberFormat.UInt32LE, 8)) {
        let nettoyage = rapport.getNumber(NumberFormat.UInt32LE, 0)
        if (nettoyage != dernierNettoyage) {
            dernierNettoyage = nettoyage
            arreterSortieSon()
        }
    }
    let dureeMs = 50
    for (let i = 0; i < son.length; i += 12) dureeMs += son.getNumber(NumberFormat.UInt16LE, i + 4)
    sonsEnCours.push(son)
    finSonMs.push(maintenant + dureeMs)
    music.playInstructions(0, son)
}
// Rend muets tous les sons en cours sans arrêter la sortie du son : l'onde 0 est le silence, et avec une milliseconde
// par étape, le reste se termine tout de suite. Le simulateur joue une copie ; là, on arrête la sortie.
function faireTaire() {
    if (!rapportMemoire()) arreterSortieSon()
    while (sonsEnCours.length > 0) {
        let son = sonsEnCours.pop()
        finSonMs.pop()
        for (let i = 0; i < son.length; i += 12) {
            son.setNumber(NumberFormat.UInt8LE, i, 0)
            son.setNumber(NumberFormat.UInt16LE, i + 4, 1)
        }
    }
}
// Joue des notes de même durée comme un seul son (onde triangulaire).
function jouerNotes(notes: number[], dureeNoteMs: number) {
    let doux = (music.volume() * music.volume()) >> 8
    let son = control.createBuffer(notes.length * 12)
    for (let i = 0; i < notes.length; i++) {
        let fort = notes[i] == 0 ? 0 : (255 * doux) >> 6
        son.setNumber(NumberFormat.UInt8LE, i * 12, 1)
        son.setNumber(NumberFormat.UInt16LE, i * 12 + 2, notes[i])
        son.setNumber(NumberFormat.UInt16LE, i * 12 + 4, dureeNoteMs)
        son.setNumber(NumberFormat.UInt16LE, i * 12 + 6, fort)
        son.setNumber(NumberFormat.UInt16LE, i * 12 + 8, fort)
        son.setNumber(NumberFormat.UInt16LE, i * 12 + 10, notes[i])
    }
    envoyerSon(son)
}
// Un son qui glisse d'une hauteur et d'un volume à l'autre.
function jouerGlissement(formeOnde: WaveShape, deHauteur: number, aHauteur: number,
    deVolume: number, aVolume: number, dureeMs: number) {
    envoyerSon(music.createSoundEffect(formeOnde, deHauteur, aHauteur, deVolume, aVolume, dureeMs,
        SoundExpressionEffect.None, InterpolationCurve.Curve).toBuffer())
}
function jouerSon(sorteSon: number) {
    if (!sonActif) return
    if (sorteSon == 2) jouerNotes(sonReussite, 212)
    else if (sorteSon == 3) jouerNotes(sonCristal, 184)
    else {
        if (volumeEtapes != music.volume()) {
            volumeEtapes = music.volume()
            etapesCreuser = sonCreuser.toBuffer()
            etapesPoser = sonPoser.toBuffer()
        }
        envoyerSon((sorteSon == 0 ? etapesCreuser : etapesPoser).slice(0))
    }
}
function jouerSonFilm(chapitre: number) {
    // Chaque chapitre du film (filmChapitreAuMoment) a son propre son à son entrée.
    if (chapitre == dernierChapitreFilm) return
    dernierChapitreFilm = chapitre
    if (!sonActif) return
    if (chapitre == 0) {
        jouerGlissement(WaveShape.Sine, 65, 98, 45, 15, 4400)
        jouerNotes([131, 196, 294, 392, 330, 392, 294, 196], 552)
    }
    if (chapitre == 1) jouerGlissement(WaveShape.Triangle, 130, 1046, 12, 85, 2200)
    if (chapitre == 2) {
        jouerGlissement(WaveShape.Noise, 150, 2100, 12, 90, 2400)
        jouerNotes([262, 294, 330, 392, 523, 0, 659, 784], 332)
    }
    // La carte « Calliope Hacker présente » reçoit une mélodie de reconnaissance ; le titre (chapitre 4) joue les mêmes
    // notes plus lentement.
    if (chapitre == 3) {
        jouerNotes(melodieFilm, 428)
        jouerGlissement(WaveShape.Triangle, 260, 65, 110, 0, 1200)
    }
    if (chapitre == 4) {
        jouerGlissement(WaveShape.Sawtooth, 120, 35, 115, 0, 1400)
        jouerNotes(melodieFilm, 600)
    }
    if (chapitre == 5) jouerNotes([659, 784, 1047], 272)
}
