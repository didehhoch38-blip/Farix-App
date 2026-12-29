# Installer Farix

## Ce qu'il faut

- Windows 10 ou 11, en 64 bits
- .NET Framework 4.8, déjà présent sur Windows 11 et sur les versions récentes de Windows 10
- Microsoft Office ou LibreOffice, seulement pour Word en PDF et PowerPoint en PDF

## Depuis le Microsoft Store

C'est le plus simple : ouvrez [Farix dans le Microsoft Store](https://apps.microsoft.com/detail/9nwbr8ppdq17) et cliquez sur « Télécharger » ou « Installer ». Windows n'affiche pas d'avertissement et les mises à jour se font toutes seules.

## Sans le Store, avec Farix.exe

1. Ouvrez la [dernière version](https://github.com/didehhoch38-blip/Farix-App/releases/latest).
2. Sous « Assets », cliquez sur `Farix.exe`.
3. Rangez le fichier où vous voulez, par exemple sur le Bureau.

Il n'y a rien à installer. Double-cliquez sur `Farix.exe` pour l'ouvrir.

## Windows affiche un avertissement

Cela concerne seulement `Farix.exe`, qui n'a pas de certificat de signature. La version du Microsoft Store est signée par Microsoft. Avec `Farix.exe`, Windows peut afficher « Windows a protégé votre ordinateur » ou « éditeur inconnu ».

Avant d'aller plus loin, vérifiez que le fichier vient bien de cette page. Dans PowerShell, depuis le dossier du fichier :

```powershell
Get-FileHash .\Farix.exe
```

Le résultat doit être le même que l'empreinte SHA-256 écrite dans la version que vous avez téléchargée. Si c'est le cas, cliquez sur « Informations complémentaires », puis « Exécuter quand même ».

Si l'empreinte est différente, supprimez le fichier.

### « Le Contrôle intelligent des applications a bloqué une application »

Sur certains ordinateurs Windows 11, cette protection refuse les programmes sans certificat, et il n'y a pas de bouton pour continuer. Ne la désactivez pas : installez plutôt [Farix depuis le Microsoft Store](https://apps.microsoft.com/detail/9nwbr8ppdq17).

## Sur un ordinateur de travail

Demandez d'abord l'accord de votre service informatique. Si l'antivirus ou une règle de l'entreprise bloque Farix, ne désactivez rien : c'est à eux de l'autoriser.

## Android

Il faut Android 8 ou plus récent.

1. Sur le téléphone, téléchargez [Farix-Android.apk](https://github.com/didehhoch38-blip/Farix-App/releases/latest/download/Farix-Android.apk).
2. Ouvrez le fichier. Android demande la première fois si vous autorisez votre navigateur à installer des applications, car Farix n'est pas encore dans le Play Store.
3. Touchez « Installer ». Vous pouvez ensuite retirer cette autorisation dans les réglages.

Le scanner a besoin des services Google Play, présents sur la plupart des téléphones. Au premier scan, il lui faut internet pour télécharger ses éléments ; ensuite, il marche en général sans connexion. Si Farix demande une mise à jour, mettez à jour « Android System WebView » et Chrome dans le Play Store.

## iPhone et iPad

L'application n'est pas encore disponible. En attendant, ouvrez [Farix dans Safari](https://didehhoch38-blip.github.io/Farix-App/app/), touchez Partager, puis « Sur l'écran d'accueil ». Le scanner n'y est pas.

## Mac

Il faut macOS 13.3 ou plus récent. La même version convient aux puces Apple et Intel.

1. Téléchargez [Farix-Mac.dmg](https://github.com/didehhoch38-blip/Farix-App/releases/latest/download/Farix-Mac.dmg), ouvrez-le et glissez Farix dans Applications.
2. À la première ouverture, macOS le bloque, car Farix n'est pas validé par Apple. Vérifiez d'abord l'empreinte du fichier, écrite dans la [dernière version](https://github.com/didehhoch38-blip/Farix-App/releases/latest). Si c'est la même, ouvrez Réglages Système, Confidentialité et sécurité, puis « Ouvrir quand même ».

## Linux

En 64 bits, avec un système de 2022 ou plus récent :

- **Ubuntu, Debian, Mint** : [Farix-Linux.deb](https://github.com/didehhoch38-blip/Farix-App/releases/latest/download/Farix-Linux.deb), puis double-clic, ou `sudo apt install ./Farix-Linux.deb`
- **Fedora, openSUSE** : [Farix-Linux.rpm](https://github.com/didehhoch38-blip/Farix-App/releases/latest/download/Farix-Linux.rpm)
- **Autres** : [Farix-Linux.AppImage](https://github.com/didehhoch38-blip/Farix-App/releases/latest/download/Farix-Linux.AppImage), à rendre exécutable, puis double-clic

## Ce qui change selon l'appareil

Word en PDF, PowerPoint en PDF et la lecture des pages scannées existent seulement sur Windows. Un PDF de plusieurs centaines de pages peut être trop lourd pour un téléphone.

Prenez le code pour acheter une clé dans l'application elle-même : la clé est liée à cet appareil. Dans un navigateur, effacer les données efface aussi la clé et change le code.

## Mettre à jour

Depuis la version 3.3.0, Farix regarde à l'ouverture si une version plus récente existe. Si c'est le cas, cliquez sur « Mettre à jour » : votre clé et vos réglages restent en place.

- **Windows, Mac et AppImage** : Farix se remplace, puis se rouvre.
- **Android** : Android demande votre accord. La première fois, autorisez Farix à installer sa mise à jour.
- **Linux (deb et rpm)** : le système demande votre mot de passe.
- **Microsoft Store et navigateur** : la mise à jour se fait toute seule.

Farix n'installe qu'un fichier signé par nous. Rien ne s'installe sans votre accord, et rien n'est envoyé.

**Si votre version est plus ancienne que la 3.3.0**, téléchargez Farix une dernière fois et remplacez l'ancien. Votre clé reste valable.

## Supprimer

**Version du Microsoft Store** : clic droit sur Farix dans le menu Démarrer, puis « Désinstaller ». Gardez votre clé quelque part : vous pourrez la remettre sur le même ordinateur.

**Farix.exe** : supprimez le fichier. Si vous aviez activé Farix Pro, votre clé reste dans le dossier `%APPDATA%\Farix`, que vous pouvez supprimer aussi.
