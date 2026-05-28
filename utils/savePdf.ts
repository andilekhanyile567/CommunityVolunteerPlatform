import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

const cleanFileName = (fileName: string) => {
  const withExtension = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  return withExtension.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_');
};

export const savePdfDocument = async (uri: string, fileName: string, dialogTitle: string) => {
  const safeName = cleanFileName(fileName);

  if (Platform.OS === 'android') {
    const initialUri = FileSystem.StorageAccessFramework.getUriForDirectoryInRoot('Download');
    const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync(initialUri);

    if (!permissions.granted) {
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle,
        });
        return uri;
      }
      throw new Error('Please choose a folder to save the PDF.');
    }

    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const targetUri = await FileSystem.StorageAccessFramework.createFileAsync(
      permissions.directoryUri,
      safeName,
      'application/pdf'
    );
    await FileSystem.StorageAccessFramework.writeAsStringAsync(targetUri, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return targetUri;
  }

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle,
    UTI: 'com.adobe.pdf',
  });
  return uri;
};
