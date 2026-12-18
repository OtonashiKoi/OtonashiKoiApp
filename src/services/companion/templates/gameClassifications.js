'use strict';
const { BASE_JOBS, getBranchesForBase } = require('../../../shared/jobAdvancement');
const { TOWER_ROLES } = require('../../../shared/towerRoles');
function gameClassifications() {
  const jobs=[];
  for(const [key,job] of Object.entries(BASE_JOBS)){
    jobs.push({key,name:job.name,tier:1});
    for(const branch of getBranchesForBase(key))jobs.push({key:branch.id,name:branch.name,tier:2});
  }
  return {jobs,roles:Object.values(TOWER_ROLES).map(r=>({key:r.key,name:r.label}))};
}
module.exports={gameClassifications};
