/**
 * 027 T002 -- the List and Members tabs are pinned (contract C2, SC-004, FR-021).
 *
 * The expected values are literals captured from the unchanged FamilyService.js on release/1.0,
 * before feature 027 touched it. No snapshots: jest will not write them under --ci. This guard
 * passes by design from the day it is written, and must keep passing.
 */
import { toListData, toMembersData } from '../FamilyService';
import { exampleFamily, marriedBrotherFamily, adapted } from '../testFixtures/familyFixtures';

const exampleList = {
  families: [
    {
      id: 'owner',
      name: 'Sami Haddad',
      role: '',
      avatar: 'https://img.test/sami.jpg',
      linkedUserId: 'u-owner',
      isMe: true,
      spouse: null,
      children: []
    },
    {
      id: 'sister',
      name: 'Dana Haddad',
      role: '',
      avatar: null,
      linkedUserId: 'u-sister',
      spouse: null,
      children: []
    },
    {
      id: 'brother',
      name: 'Omar Haddad',
      role: '',
      avatar: null,
      linkedUserId: null,
      spouse: null,
      children: []
    },
    {
      id: 'father',
      name: 'Karim Haddad',
      role: 'Husband',
      avatar: 'https://img.test/karim.jpg',
      linkedUserId: 'u-father',
      spouse: {
        id: 'mother',
        name: 'Lina Haddad',
        role: 'wife',
        avatar: null,
        linkedUserId: null
      },
      children: [
        {
          id: 'owner',
          name: 'Sami Haddad',
          avatar: 'https://img.test/sami.jpg',
          linkedUserId: 'u-owner'
        },
        {
          id: 'brother',
          name: 'Omar Haddad',
          avatar: null,
          linkedUserId: null
        },
        {
          id: 'sister',
          name: 'Dana Haddad',
          avatar: null,
          linkedUserId: 'u-sister'
        }
      ]
    },
    {
      id: 'grandfather',
      name: 'Yusuf Haddad',
      role: '',
      avatar: 'https://img.test/yusuf.jpg',
      linkedUserId: null,
      spouse: null,
      children: [
        {
          id: 'father',
          name: 'Karim Haddad',
          avatar: 'https://img.test/karim.jpg',
          linkedUserId: 'u-father'
        }
      ]
    }
  ]
};

const exampleMembers = {
  people: [
    {
      id: 'grandfather',
      name: 'Yusuf Haddad',
      birthYear: 1945,
      avatar: 'https://img.test/yusuf.jpg',
      location: null,
      lat: null,
      lng: null,
      linkedUserId: null
    },
    {
      id: 'father',
      name: 'Karim Haddad',
      birthYear: 1968,
      avatar: 'https://img.test/karim.jpg',
      location: null,
      lat: null,
      lng: null,
      linkedUserId: 'u-father'
    },
    {
      id: 'brother',
      name: 'Omar Haddad',
      birthYear: 1991,
      avatar: null,
      location: null,
      lat: null,
      lng: null,
      linkedUserId: null
    },
    {
      id: 'owner',
      name: 'Sami Haddad',
      birthYear: 1994,
      avatar: 'https://img.test/sami.jpg',
      location: null,
      lat: null,
      lng: null,
      linkedUserId: 'u-owner',
      isMe: true
    },
    {
      id: 'sister',
      name: 'Dana Haddad',
      birthYear: 1997,
      avatar: null,
      location: null,
      lat: null,
      lng: null,
      linkedUserId: 'u-sister'
    },
    {
      id: 'mother',
      name: 'Lina Haddad',
      birthYear: null,
      avatar: null,
      location: null,
      lat: null,
      lng: null,
      linkedUserId: null
    }
  ]
};

const marriedList = {
  families: [
    {
      id: 'owner',
      name: 'Sami Haddad',
      role: '',
      avatar: 'https://img.test/sami.jpg',
      linkedUserId: 'u-owner',
      isMe: true,
      spouse: null,
      children: []
    },
    {
      id: 'nephew',
      name: 'Adam Haddad',
      role: '',
      avatar: null,
      linkedUserId: null,
      spouse: null,
      children: []
    },
    {
      id: 'sister',
      name: 'Dana Haddad',
      role: '',
      avatar: null,
      linkedUserId: 'u-sister',
      spouse: null,
      children: []
    },
    {
      id: 'brother',
      name: 'Omar Haddad',
      role: 'Husband',
      avatar: null,
      linkedUserId: null,
      spouse: {
        id: 'brother-wife',
        name: 'Rana Haddad',
        role: 'wife',
        avatar: null,
        linkedUserId: null
      },
      children: [
        {
          id: 'nephew',
          name: 'Adam Haddad',
          avatar: null,
          linkedUserId: null
        }
      ]
    },
    {
      id: 'father',
      name: 'Karim Haddad',
      role: 'Husband',
      avatar: 'https://img.test/karim.jpg',
      linkedUserId: 'u-father',
      spouse: {
        id: 'mother',
        name: 'Lina Haddad',
        role: 'wife',
        avatar: null,
        linkedUserId: null
      },
      children: [
        {
          id: 'owner',
          name: 'Sami Haddad',
          avatar: 'https://img.test/sami.jpg',
          linkedUserId: 'u-owner'
        },
        {
          id: 'brother',
          name: 'Omar Haddad',
          avatar: null,
          linkedUserId: null
        },
        {
          id: 'sister',
          name: 'Dana Haddad',
          avatar: null,
          linkedUserId: 'u-sister'
        }
      ]
    },
    {
      id: 'grandfather',
      name: 'Yusuf Haddad',
      role: '',
      avatar: 'https://img.test/yusuf.jpg',
      linkedUserId: null,
      spouse: null,
      children: [
        {
          id: 'father',
          name: 'Karim Haddad',
          avatar: 'https://img.test/karim.jpg',
          linkedUserId: 'u-father'
        }
      ]
    }
  ]
};

const marriedMembers = {
  people: [
    {
      id: 'grandfather',
      name: 'Yusuf Haddad',
      birthYear: 1945,
      avatar: 'https://img.test/yusuf.jpg',
      location: null,
      lat: null,
      lng: null,
      linkedUserId: null
    },
    {
      id: 'father',
      name: 'Karim Haddad',
      birthYear: 1968,
      avatar: 'https://img.test/karim.jpg',
      location: null,
      lat: null,
      lng: null,
      linkedUserId: 'u-father'
    },
    {
      id: 'brother',
      name: 'Omar Haddad',
      birthYear: 1991,
      avatar: null,
      location: null,
      lat: null,
      lng: null,
      linkedUserId: null
    },
    {
      id: 'brother-wife',
      name: 'Rana Haddad',
      birthYear: 1993,
      avatar: null,
      location: null,
      lat: null,
      lng: null,
      linkedUserId: null
    },
    {
      id: 'owner',
      name: 'Sami Haddad',
      birthYear: 1994,
      avatar: 'https://img.test/sami.jpg',
      location: null,
      lat: null,
      lng: null,
      linkedUserId: 'u-owner',
      isMe: true
    },
    {
      id: 'sister',
      name: 'Dana Haddad',
      birthYear: 1997,
      avatar: null,
      location: null,
      lat: null,
      lng: null,
      linkedUserId: 'u-sister'
    },
    {
      id: 'nephew',
      name: 'Adam Haddad',
      birthYear: 2020,
      avatar: null,
      location: null,
      lat: null,
      lng: null,
      linkedUserId: null
    },
    {
      id: 'mother',
      name: 'Lina Haddad',
      birthYear: null,
      avatar: null,
      location: null,
      lat: null,
      lng: null,
      linkedUserId: null
    }
  ]
};

describe('List and Members tabs are unchanged', () => {
  it('toListData is unchanged for the example family', () => {
    expect(toListData(adapted(exampleFamily()))).toEqual(exampleList);
  });

  it('toMembersData is unchanged for the example family', () => {
    expect(toMembersData(adapted(exampleFamily()))).toEqual(exampleMembers);
  });

  it('toListData is unchanged for a family with a married sibling', () => {
    expect(toListData(adapted(marriedBrotherFamily()))).toEqual(marriedList);
  });

  it('toMembersData is unchanged for a family with a married sibling', () => {
    expect(toMembersData(adapted(marriedBrotherFamily()))).toEqual(marriedMembers);
  });
});
