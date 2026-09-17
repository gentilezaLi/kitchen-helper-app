/**
 * 调用云函数封装
 * @param {string} name 云函数名
 * @param {object} data 参数
 */
export function callCloud(name, data = {}) {
  return wx.cloud
    .callFunction({ name, data })
    .then((res) => {
      console.log(`[cloud] ${name} raw`, res);
      const result = res.result;
      if (result == null) {
        return Promise.reject(new Error(`${name} 无返回，请确认云函数已部署`));
      }
      if (result.success === false) {
        return Promise.reject(new Error(result.message || `${name} 调用失败`));
      }
      return result;
    })
    .catch((err) => {
      console.error(`[cloud] ${name} failed`, err);
      return Promise.reject(err);
    });
}

/**
 * 上传文件到云存储
 * @param {string} cloudPath 云端路径
 * @param {string} filePath 本地临时路径
 */
export function uploadFile(cloudPath, filePath) {
  return wx.cloud.uploadFile({ cloudPath, filePath }).then((res) => res.fileID);
}

/**
 * 删除云存储文件
 * @param {string|string[]} fileList
 */
export function deleteFiles(fileList) {
  const list = Array.isArray(fileList) ? fileList : [fileList];
  const valid = list.filter(Boolean);
  if (!valid.length) return Promise.resolve();
  return wx.cloud.deleteFile({ fileList: valid });
}

export default { callCloud, uploadFile, deleteFiles };
