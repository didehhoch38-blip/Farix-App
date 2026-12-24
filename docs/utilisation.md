# Utiliser Farix

## Le principe

Vous pouvez commencer de deux façons :

- **par le fichier** : glissez-le dans la fenêtre. Seuls les outils qui lui conviennent restent actifs ;
- **par l'outil** : cliquez dessus, puis choisissez ou glissez vos fichiers.

On peut aussi déposer des fichiers directement sur l'icône `Farix.exe`.

Le résultat est rangé à côté de l'original. « Changer de dossier » permet de choisir un autre endroit. Farix n'écrase jamais un fichier : si le nom est déjà pris, il ajoute « (2) ».

Sans clé Farix Pro, chaque résultat porte le filigrane Farix. [Comment l'enlever](activation.md)

## Convertir

**PDF en Word.** Farix reprend le texte, les tableaux, les images et la mise en page. Le résultat est très proche de l'original quand le document est simple, moins quand la mise en page est chargée. Une page scannée est lue automatiquement, sans le gras ni les puces : relisez le résultat.

**PDF en Excel.** Les tableaux deviennent des cellules, et les nombres de vrais nombres.

**PDF en PowerPoint.** Chaque page devient une diapositive, sous forme d'image. Le texte n'y est pas modifiable.

**Word en PDF, PowerPoint en PDF.** Il faut Microsoft Office ou LibreOffice sur l'ordinateur.

**Images en PDF.** Avec plusieurs images, choisissez un seul PDF ou un PDF par image. Formats acceptés : PNG, JPG, BMP, GIF, TIFF et WebP.

**JPG en PNG, PNG en JPG.** Le JPG ne connaît pas la transparence : elle devient blanche.

## Travailler un PDF

**Réunir.** Glissez au moins deux fichiers : PDF, Word, PowerPoint ou images. Les flèches changent leur ordre.

**Découper.** Faites un fichier par page, ou gardez seulement certaines pages. Par exemple, `1-3, 5` donne un fichier avec les pages 1 à 3, et un autre avec la page 5.

![Découper un PDF](images/decouper.png)

**Compresser.** « Garder une bonne qualité » convient presque toujours. « Le plus petit possible » réduit davantage les images. Un PDF qui ne contient que du texte maigrit peu.

**Protéger.** Le mot de passe sera demandé à l'ouverture (chiffrement AES-256). Notez-le bien : s'il est perdu, personne ne pourra ouvrir le fichier.

**Filigrane.** Posez votre texte ou votre logo sur toutes les pages : en grand, ou dans un coin. Le filigrane en grand peut être léger ou bien visible.

**Numéroter.** Choisissez la place et l'aspect des numéros, la première page à numéroter et le premier numéro.

![Numéroter un PDF](images/numeroter.png)

## Modifier un PDF

![Modifier un PDF](images/modifier.png)

| Outil | Comment faire |
|---|---|
| Écrire | Cliquez à l'endroit voulu et tapez. La taille et la couleur se choisissent en haut. |
| Surligner | Glissez sur le passage. |
| Signer | Dessinez à la souris. |
| Image | Choisissez une image, puis glissez pour la placer. Pratique pour une signature scannée. |
| Couvrir | Glissez pour poser un rectangle blanc. |

En bas, vous pouvez tourner la page, la déplacer, la retirer, ou annuler la dernière action.

**Raccourcis :** `Ctrl+Z` pour annuler, `Page précédente` et `Page suivante` pour changer de page, `Échap` pour finir d'écrire.

« Enregistrer » crée une copie dont le nom se termine par « (modifié) ».

> **Attention.** « Couvrir » cache un passage à l'œil, mais le texte reste dans le fichier et peut être retrouvé. Ne l'utilisez pas pour des informations confidentielles.

Farix ne réécrit pas le texte déjà présent dans un PDF. Pour cela, passez par PDF en Word.
