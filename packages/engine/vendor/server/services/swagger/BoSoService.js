import uniqBy from 'lodash/uniqBy';
import flattenDeep from 'lodash/flattenDeep';
import {
    loadBosoByPage,
    updateBoso,
    removeBoso,
    countTotalBoso,
    readBosoHasPopulation,
    upsertBoso
} from '../../utils/vlsresources';
import { handleGetPageLongSo } from './LongSoService';
import { loadBosoByPage as getBosoAtPage } from '../../models/BoSo';
import Logger from '../../utils/Logger';

const handleBoSo = (boSo) => {
    const {
        _id, name, description, active, cacLongSo, latestModified
    } = boSo;
    return {
        id: _id, name, description, active, cacLongSo: cacLongSo.map(handleGetPageLongSo), latestModified
    };
};

const getBoSoById = async (boSoId) => handleBoSo(await readBosoHasPopulation(boSoId).exec());

export const getListBoSoByIds = async (boSoIds) => {
    const listBoSo = await Promise.all(boSoIds.split(',').map(getBoSoById));
    const listLongSo = flattenDeep(listBoSo.map(boSo => boSo.cacLongSo));
    return uniqBy(listLongSo, 'id');
};

export const getBoSo = async (pageSize, pageNum, conditions) => {
    // const [cacBoSo, count] = await Promise.all([
    //     loadBosoByPage(pageNum, pageSize).exec(),
    //     countTotalBoso()
    // ]);
    // const results = cacBoSo.map(handleBoSo);
    // return { results, count };
    const { docs, total: count } = await getBosoAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleBoSo),
        count
    };
};

export const saveBoSo = async (body) => {
    const {
        id,
        name, description, cacLongSo = []
    } = body;
    const cacLongsoIds = cacLongSo.map(longso => longso.id);
    // Logger.debug('cacLongSo', cacLongSo);
    // Logger.debug('cacLongsoIds', cacLongsoIds);
    const newBoSoId = await upsertBoso(id, { name, description, cacLongSo: cacLongsoIds });
    return getBoSoById(newBoSoId);
};

export const deleteBoSo = async (body) => {
    try {
        const { id, force } = body;
        if (force === true) {
            await removeBoso(id).exec();
        } else {
            await updateBoso(id, undefined, undefined, false).exec();
        }
        return true;
    } catch (error) {
        // console.error(error);
        return false;
    }
};
